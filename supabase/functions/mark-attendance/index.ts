// Attendly: attendance gateway (check-in, check-out, phone registration, pre-check).
// All verification (device, location, PIN, server time) happens in the database functions.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ok: false, error: "input" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const { data: { user } } = await asUser.auth.getUser();
  if (!user) return json({ ok: false, error: "auth" }, 401);

  const b = await req.json().catch(() => ({}));
  const action = String(b.action ?? "");
  const device = typeof b.device === "string" ? b.device : "";
  if (device.length < 32 || device.length > 200) return json({ ok: false, error: "input" }, 400);

  const admin = createClient(url, Deno.env.get("SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  let res;

  if (action === "precheck") {
    res = await admin.rpc("precheck_attendance", { p_user: user.id, p_device: device, p_lat: num(b.lat), p_lng: num(b.lng), p_acc: num(b.acc) });
  } else if (action === "in" || action === "out") {
    if (!/^\d{6}$/.test(String(b.pin ?? ""))) return json({ ok: false, error: "input" }, 400);
    res = await admin.rpc("mark_attendance", { p_user: user.id, p_pin: String(b.pin), p_device: device, p_lat: num(b.lat), p_lng: num(b.lng), p_acc: num(b.acc), p_action: action });
  } else if (action === "register") {
    if (!/^\d{6}$/.test(String(b.pin ?? ""))) return json({ ok: false, error: "input" }, 400);
    res = await admin.rpc("register_device", { p_user: user.id, p_pin: String(b.pin), p_secret: device, p_label: String(b.label ?? "").slice(0, 80) });
  } else {
    return json({ ok: false, error: "input" }, 400);
  }
  return json(res.error ? { ok: false, error: "server" } : res.data);
});
