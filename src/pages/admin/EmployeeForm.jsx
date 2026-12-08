import { useState } from "react";
import { callFn, useApp } from "../../lib/hooks.js";
import { Field, Icon, Modal, useToast, copyText } from "../../components/ui.jsx";
import { todayStr } from "../../lib/dates.js";
import { realEmail } from "../../lib/labels.js";

export function CredentialsModal({ data, onClose, title = "Share these details once" }) {
  const toast = useToast();
  const rows = [["Employee ID", data.emp_code], [data.email ? "Email" : "Sign in with", data.email || data.login_id || data.emp_code], ["Temporary password", data.temp_password], ["Check-in PIN", data.pin]].filter((r) => r[1]);
  const text = rows.map((r) => r.join(": ")).join("\n");
  return (
    <Modal title={title} sub="These are shown only now and are not stored anywhere readable. Give them to the employee in person or by a private message." onClose={onClose}
      foot={<><button className="btn" onClick={async () => toast((await copyText(text)) ? "Copied" : "Could not copy. Select the text instead.", "good")}><Icon n="copy" s={16} />Copy all</button><button className="btn primary" onClick={onClose}>I have saved them</button></>}>
      <dl className="creds">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <div className="alert info"><Icon n="info" /><p>{data.temp_password ? "The employee will be asked to choose their own password the first time they sign in. " : ""}The PIN is used for every check-in; it can be reset any time.</p></div>
    </Modal>
  );
}

export function EmployeeForm({ person, onClose, onSaved }) {
  const { isSuper, profiles, reloadCore } = useApp();
  const toast = useToast();
  const edit = !!person;
  const [f, setF] = useState({ full_name: person?.full_name || "", email: realEmail(person?.email), mobile: person?.mobile || "", dept: person?.dept || "", title: person?.title || "", joined: person?.joined || todayStr(), role: person?.role || "employee" });
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), [creds, setCreds] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const depts = [...new Set(profiles.map((p) => p.dept).filter(Boolean))].sort();

  const submit = async (e) => {
    e.preventDefault(); setErr("");
    if (f.full_name.trim().length < 2) return setErr("Enter the employee's full name.");
    const em = f.email.replace(/\s/g, "");
    if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) return setErr("That email address is not valid. Remove any spaces, or leave it blank.");
    if (f.mobile && !/^[0-9+() -]{7,20}$/.test(f.mobile)) return setErr("Enter a valid mobile number, digits only.");
    setBusy(true);
    const r = await callFn("admin-actions", edit ? { action: "update_employee", id: person.id, ...f, email: em } : { action: "create_employee", ...f, email: em });
    setBusy(false);
    if (!r?.ok) return setErr(r?.error || "Could not save. Try again.");
    await reloadCore();
    if (edit) { toast("Employee updated"); onSaved?.(); onClose(); }
    else { setCreds(r); onSaved?.(r); }
  };

  if (creds) return <CredentialsModal data={creds} onClose={onClose} title={`${f.full_name} has been added`} />;
  return (
    <Modal title={edit ? "Edit employee" : "Add employee"} sub={edit ? person.emp_code : "A login and a check-in PIN are created for them automatically."} onClose={onClose} wide
      foot={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" form="emp-form" disabled={busy}>{busy ? "Saving…" : edit ? "Save changes" : "Add employee"}</button></>}>
      <form id="emp-form" onSubmit={submit} className="grid2">
        <Field label="Full name" className="span2"><input value={f.full_name} onChange={set("full_name")} maxLength={80} autoFocus required /></Field>
        <Field label="Email (optional)" hint={edit ? "Leave blank to keep the current login." : "If blank, they sign in with their Employee ID."}><input type="text" inputMode="email" autoComplete="off" value={f.email} onChange={set("email")} /></Field>
        <Field label="Mobile number"><input inputMode="tel" value={f.mobile} onChange={set("mobile")} placeholder="98xxxxxxxx" /></Field>
        <Field label="Department"><input list="dept-list" value={f.dept} onChange={set("dept")} maxLength={60} placeholder="e.g. Sales" /><datalist id="dept-list">{depts.map((d) => <option key={d} value={d} />)}</datalist></Field>
        <Field label="Job title"><input value={f.title} onChange={set("title")} maxLength={80} placeholder="e.g. Accountant" /></Field>
        <Field label="Joining date"><input type="date" value={f.joined || ""} onChange={set("joined")} /></Field>
        <Field label="Role" hint={isSuper ? "Admins can manage staff, devices and reports." : "Only a super admin can create admins."}>
          <select value={f.role} onChange={set("role")} disabled={!isSuper}><option value="employee">Employee</option><option value="hr_admin">HR admin</option><option value="super_admin">Super admin</option></select>
        </Field>
        {err && <div className="alert bad span2" role="alert"><Icon n="alert" /><p>{err}</p></div>}
      </form>
    </Modal>
  );
}
