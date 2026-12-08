// Attendly: admin-only account actions that need the service-role key.
// The caller must be a signed-in admin (verified through is_admin(), which also enforces MFA when enabled).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const pick = (s: string) => s[crypto.getRandomValues(new Uint32Array(1))[0] % s.length];

function genPassword(): string {
  const U = "ABCDEFGHJKMNPQRSTUVWXYZ", L = "abcdefghijkmnpqrstuvwxyz", D = "23456789", S = "@#$%&*";
  const all = U + L + D;
  const chars = [pick(U), pick(L), pick(D), pick(S)];
  while (chars.length < 12) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join("");
}
const weakPin = (p: string) => /^(\d)\1{5}$/.test(p) || "0123456789".includes(p) || "9876543210".includes(p);
function genPin(): string {
  for (;;) { const p = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0"); if (!weakPin(p)) return p; }
}
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ok: false, error: "Use POST" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const { data: { user } } = await asUser.auth.getUser();
  if (!user) return json({ ok: false, error: "Please sign in again." }, 401);
  const { data: isAdm } = await asUser.rpc("is_admin");
  if (!isAdm) return json({ ok: false, error: "Admin access required." }, 403);
  const { data: isSup } = await asUser.rpc("is_super");

  const admin = createClient(url, Deno.env.get("SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const b = await req.json().catch(() => ({}));
  const log = (action: string, detail: Record<string, unknown>, severity = "info", target?: string) =>
    admin.from("activity_log").insert({ actor: user.id, action, detail, severity, target: target ?? null });
  const notify = (uid: string, title: string, body: string) => admin.from("notifications").insert({ user_id: uid, kind: "account", title, body });

  const loadTarget = async (id: unknown) => {
    if (typeof id !== "string") return null;
    const { data } = await admin.from("profiles").select("*").eq("id", id).maybeSingle();
    return data;
  };
  const mayTouch = (t: { role: string }) => isSup || t.role !== "super_admin";

  switch (b.action) {
    case "create_employee": {
      const full_name = clean(b.full_name, 80), email = clean(b.email, 120).toLowerCase();
      const mobile = clean(b.mobile, 20), dept = clean(b.dept, 60), title = clean(b.title, 80);
      const role = ["employee", "hr_admin", "super_admin"].includes(b.role) ? b.role : "employee";
      const joined = /^\d{4}-\d{2}-\d{2}$/.test(b.joined ?? "") ? b.joined : null;
      if (full_name.length < 2) return json({ ok: false, error: "Enter the employee's full name." }, 400);
      if (email && !EMAIL.test(email)) return json({ ok: false, error: "That email address is not valid. Remove any spaces, or leave it blank." }, 400);
      if (mobile && !/^[0-9+() -]{7,20}$/.test(mobile)) return json({ ok: false, error: "Enter a valid mobile number." }, 400);
      if (role !== "employee" && !isSup) return json({ ok: false, error: "Only a super admin can create admin accounts." }, 403);
      let pin = clean(b.pin, 6);
      if (pin) { if (!/^\d{6}$/.test(pin)) return json({ ok: false, error: "The PIN must be exactly 6 digits." }, 400); if (weakPin(pin)) return json({ ok: false, error: "Choose a PIN that is not a repeated or sequential number." }, 400); }
      else pin = genPin();

      const { data: code } = await admin.rpc("next_emp_code");
      const password = genPassword();
      const generated = !email;
      const loginEmail = email || `${String(code).toLowerCase()}@staff.attendly.app`;
      const created = await admin.auth.admin.createUser({ email: loginEmail, password, email_confirm: true, user_metadata: { full_name } });
      if (created.error || !created.data.user) {
        const m = created.error?.message ?? "";
        return json({ ok: false, error: /already|registered|exists/i.test(m) ? "An account with this email already exists." : "Could not create the account." }, 409);
      }
      const uid = created.data.user.id;
      const ins = await admin.from("profiles").insert({ id: uid, role, emp_code: code, full_name, email: loginEmail, mobile: mobile || null, dept: dept || null, title: title || null, joined, active: b.active === false ? false : true, must_change_pw: true });
      if (ins.error) { await admin.auth.admin.deleteUser(uid); return json({ ok: false, error: "Could not save the employee profile." }, 500); }
      await admin.rpc("set_pin", { uid, pin });
      await log("employee_created", { name: full_name, code, role }, "info", uid);
      return json({ ok: true, id: uid, emp_code: code, email: generated ? null : loginEmail, login_id: generated ? code : null, temp_password: password, pin });
    }

    case "update_employee": {
      const t = await loadTarget(b.id);
      if (!t) return json({ ok: false, error: "Employee not found." }, 404);
      if (!mayTouch(t)) return json({ ok: false, error: "Only a super admin can change a super admin." }, 403);
      const patch: Record<string, unknown> = {}; const changed: string[] = [];
      const set = (k: string, v: unknown) => { if (v !== undefined && v !== t[k]) { patch[k] = v; changed.push(k); } };
      if (b.full_name !== undefined) { const v = clean(b.full_name, 80); if (v.length < 2) return json({ ok: false, error: "Enter the employee's full name." }, 400); set("full_name", v); }
      if (b.mobile !== undefined) { const v = clean(b.mobile, 20); if (v && !/^[0-9+() -]{7,20}$/.test(v)) return json({ ok: false, error: "Enter a valid mobile number." }, 400); set("mobile", v || null); }
      if (b.dept !== undefined) set("dept", clean(b.dept, 60) || null);
      if (b.title !== undefined) set("title", clean(b.title, 80) || null);
      if (b.joined !== undefined) set("joined", /^\d{4}-\d{2}-\d{2}$/.test(b.joined) ? b.joined : null);
      if (b.role !== undefined && b.role !== t.role) {
        if (!isSup) return json({ ok: false, error: "Only a super admin can change roles." }, 403);
        if (t.id === user.id) return json({ ok: false, error: "You cannot change your own role." }, 400);
        if (!["employee", "hr_admin", "super_admin"].includes(b.role)) return json({ ok: false, error: "Invalid role." }, 400);
        set("role", b.role);
      }
      if (b.active !== undefined && typeof b.active === "boolean") {
        if (t.id === user.id && !b.active) return json({ ok: false, error: "You cannot deactivate your own account." }, 400);
        set("active", b.active);
      }
      if (b.email !== undefined) {
        const e = clean(b.email, 120).toLowerCase();
        if (e && !EMAIL.test(e)) return json({ ok: false, error: "That email address is not valid. Remove any spaces." }, 400);
        if (e && e !== t.email) {
          const r = await admin.auth.admin.updateUserById(t.id, { email: e, email_confirm: true });
          if (r.error) return json({ ok: false, error: "That email is already in use." }, 409);
          set("email", e);
        }
      }
      if (!changed.length) return json({ ok: true, changed: [] });
      const up = await admin.from("profiles").update(patch).eq("id", t.id);
      if (up.error) return json({ ok: false, error: "Could not save changes." }, 500);
      if (changed.includes("active")) await log(patch.active ? "employee_activated" : "employee_deactivated", { name: t.full_name, code: t.emp_code }, "info", t.id);
      const other = changed.filter((c) => c !== "active");
      if (other.length) await log(other.includes("role") ? "role_changed" : "employee_updated", { name: t.full_name, code: t.emp_code, fields: other }, other.includes("role") ? "warning" : "info", t.id);
      return json({ ok: true, changed });
    }

    case "reset_pin": {
      const t = await loadTarget(b.id);
      if (!t) return json({ ok: false, error: "Employee not found." }, 404);
      if (!mayTouch(t)) return json({ ok: false, error: "Only a super admin can change a super admin." }, 403);
      let pin = clean(b.pin, 6);
      if (pin) { if (!/^\d{6}$/.test(pin)) return json({ ok: false, error: "The PIN must be exactly 6 digits." }, 400); if (weakPin(pin)) return json({ ok: false, error: "Choose a PIN that is not a repeated or sequential number." }, 400); }
      else pin = genPin();
      await admin.rpc("set_pin", { uid: t.id, pin });
      await log("pin_reset", { name: t.full_name, code: t.emp_code }, "warning", t.id);
      await notify(t.id, "Attendance PIN reset", "An admin reset your attendance PIN. Ask them for your new PIN.");
      return json({ ok: true, pin });
    }

    case "reset_password": {
      const t = await loadTarget(b.id);
      if (!t) return json({ ok: false, error: "Employee not found." }, 404);
      if (!mayTouch(t)) return json({ ok: false, error: "Only a super admin can change a super admin." }, 403);
      const password = genPassword();
      const r = await admin.auth.admin.updateUserById(t.id, { password });
      if (r.error) return json({ ok: false, error: "Could not reset the password." }, 500);
      await admin.from("profiles").update({ must_change_pw: true }).eq("id", t.id);
      await log("password_reset", { name: t.full_name, code: t.emp_code }, "warning", t.id);
      return json({ ok: true, temp_password: password });
    }

    case "delete_employee": {
      if (!isSup) return json({ ok: false, error: "Only a super admin can permanently remove an employee." }, 403);
      const t = await loadTarget(b.id);
      if (!t) return json({ ok: false, error: "Employee not found." }, 404);
      if (t.id === user.id) return json({ ok: false, error: "You cannot remove your own account." }, 400);
      if (clean(b.confirm_code, 20) !== t.emp_code) return json({ ok: false, error: "Type the employee ID exactly to confirm." }, 400);
      await admin.storage.from("avatars").remove([`${t.id}/avatar`]);
      const r = await admin.auth.admin.deleteUser(t.id);
      if (r.error) return json({ ok: false, error: "Could not remove the employee." }, 500);
      await log("employee_removed", { name: t.full_name, code: t.emp_code }, "warning");
      return json({ ok: true });
    }

    default:
      return json({ ok: false, error: "Unknown action." }, 400);
  }
});
