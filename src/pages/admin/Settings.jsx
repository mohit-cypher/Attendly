import { useRef, useState } from "react";
import { supabase } from "../../supabase.js";
import { q, useApp, useLoad } from "../../lib/hooks.js";
import { fmtDateTime } from "../../lib/dates.js";
import { leaveTypes } from "../../lib/rules.js";
import { uploadAvatar } from "../../lib/image.js";
import { Avatar, Card, Chip, Field, Icon, PageHead, Segmented, Strength, Switch, strongEnough, useToast, Confirm } from "../../components/ui.jsx";

const DAYS = [[1, "Mon"], [2, "Tue"], [3, "Wed"], [4, "Thu"], [5, "Fri"], [6, "Sat"], [0, "Sun"]];
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 24) || "leave";

export function ChangePassword() {
  const toast = useToast(); const [pw, setPw] = useState(""), [pw2, setPw2] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const go = async (e) => {
    e.preventDefault(); setErr("");
    if (!strongEnough(pw)) return setErr("Use at least 10 characters with upper and lower case letters and a number.");
    if (pw !== pw2) return setErr("The two passwords do not match.");
    setBusy(true); const { error } = await supabase.auth.updateUser({ password: pw }); setBusy(false);
    if (error) return setErr(error.message); setPw(""); setPw2(""); toast("Password changed");
  };
  return <form onSubmit={go} className="stack narrow"><Field label="New password"><input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field><Strength pw={pw} /><Field label="Repeat new password"><input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></Field>{err && <div className="alert bad" role="alert"><Icon n="alert" /><p>{err}</p></div>}<button className="btn primary" disabled={busy || !pw}>{busy ? "Saving…" : "Change password"}</button></form>;
}

function Mfa() {
  const toast = useToast(); const [st, setSt] = useState(null), [code, setCode] = useState(""), [busy, setBusy] = useState(false), [off, setOff] = useState(false);
  const f = useLoad(async () => { const { data } = await supabase.auth.mfa.listFactors(); return data?.totp?.find((x) => x.status === "verified") || null; }, []);
  const start = async () => { setBusy(true); const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "Attendly " + Date.now().toString(36) }); setBusy(false); if (error) return toast(error.message, "bad"); setSt(data); };
  const verify = async (e) => { e.preventDefault(); setBusy(true); const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: st.id, code }); setBusy(false); if (error) return toast("That code is not right. Try the newest one.", "bad"); toast("Two-step sign-in is on"); setSt(null); setCode(""); f.reload(); };
  const cancel = async () => { if (st) await supabase.auth.mfa.unenroll({ factorId: st.id }); setSt(null); setCode(""); };
  const disable = async () => { setBusy(true); const { error } = await supabase.auth.mfa.unenroll({ factorId: f.data.id }); setBusy(false); setOff(false); if (error) return toast(error.message, "bad"); toast("Two-step sign-in is off"); f.reload(); };
  if (f.loading) return null;
  if (st) return <div className="mfa"><div className="qr"><img src={st.totp.qr_code} alt="QR code to scan with your authenticator app" width="168" height="168" /></div><form onSubmit={verify} className="stack"><p className="muted">Scan the code with Google Authenticator, Authy or a similar app. If you cannot scan, type this key: <code>{st.totp.secret}</code></p><Field label="6-digit code"><input inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className="code-in" autoFocus /></Field><div className="btn-row"><button className="btn primary" disabled={busy || code.length !== 6}>Turn on</button><button type="button" className="btn" onClick={cancel}>Cancel</button></div></form></div>;
  return <div className="mfa-row"><div><b>{f.data ? "Two-step sign-in is on" : "Add a second step to your sign-in"}</b><p className="muted">{f.data ? "You are asked for a code from your authenticator app each time you sign in." : "Admins can see everyone's data, so a code from your phone adds strong protection if your password leaks."}</p></div>{f.data ? <button className="btn danger-o" onClick={() => setOff(true)}>Turn off</button> : <button className="btn primary" onClick={start} disabled={busy}>Set up</button>}{off && <Confirm title="Turn off two-step sign-in?" danger confirm="Turn off" busy={busy} text="Your account will be protected by your password alone." onNo={() => setOff(false)} onYes={disable} />}</div>;
}

export default function Settings() {
  const { me, office, reloadCore, reloadMe, theme, go, isSuper, signOut } = useApp(); const toast = useToast(); const logoRef = useRef(), photoRef = useRef();
  const t5 = (t) => (t || "").slice(0, 5);
  const [r, setR] = useState({ open_time: t5(office.open_time), close_time: t5(office.close_time), grace_min: office.grace_min ?? 15, early_grace_min: office.early_grace_min ?? 0, min_hours: office.min_hours ?? 8, half_day_enabled: !!office.half_day_enabled, overtime_enabled: !!office.overtime_enabled });
  const [off, setOff] = useState(office.weekly_off ?? [0]);
  const [lt, setLt] = useState(leaveTypes(office).map((x) => ({ ...x })));
  const [mobile, setMobile] = useState(me.mobile || ""), [busy, setBusy] = useState("");
  const anns = useLoad(() => q(supabase.from("announcements").select("*").order("created_at", { ascending: false }).limit(5)), []);
  const num = (k, lo, hi) => (e) => setR({ ...r, [k]: e.target.value === "" ? "" : Math.max(lo, Math.min(hi, Number(e.target.value))) });

  const saveOffice = async (patch, label, key) => {
    setBusy(key); const { error } = await supabase.from("office").update(patch).eq("id", 1); setBusy("");
    if (error) return toast(error.message, "bad"); await reloadCore(); toast(label + " saved");
  };
  const saveRules = () => {
    if (r.close_time <= r.open_time) return toast("Closing time must be after opening time.", "bad");
    saveOffice({ ...r, grace_min: Number(r.grace_min) || 0, early_grace_min: Number(r.early_grace_min) || 0, min_hours: Number(r.min_hours) || 0 }, "Working rules", "rules");
  };
  const saveLeave = () => {
    const names = lt.map((x) => x.name.trim()); if (names.some((n) => n.length < 2)) return toast("Every leave type needs a name.", "bad");
    if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) return toast("Two leave types have the same name.", "bad");
    const used = new Set(); const clean = lt.map((x) => { let k = x.key || slug(x.name), i = 2; const base = k; while (used.has(k)) k = base + "_" + i++; used.add(k); return { key: k, name: x.name.trim(), days: Math.max(0, Math.min(365, Number(x.days) || 0)) }; });
    saveOffice({ leave_types: clean }, "Leave types", "leave");
  };
  const logo = async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; try { const url = await uploadAvatar(me.id, f, 400); await saveOffice({ logo_url: url }, "Logo", "logo"); } catch (x) { toast(x.message, "bad"); } };
  const photo = async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; try { const url = await uploadAvatar(me.id, f); const { error } = await supabase.rpc("update_my_profile", { p_mobile: me.mobile || null, p_photo: url }); if (error) throw error; await reloadCore(); reloadMe(); toast("Photo updated"); } catch (x) { toast(x.message, "bad"); } };
  const saveProfile = async () => { if (mobile && !/^[0-9+() -]{7,20}$/.test(mobile)) return toast("Enter a valid mobile number.", "bad"); const { error } = await supabase.rpc("update_my_profile", { p_mobile: mobile || null, p_photo: me.photo_url || null }); if (error) return toast(error.message, "bad"); await reloadCore(); reloadMe(); toast("Profile saved"); };

  return (
    <div className="page">
      <PageHead title="Settings" sub="Rules, calendar, your account and security" />
      <div className="set-grid">
        <Card title="Company" icon="building" sub="Shown in the sidebar and on reports">
          <div className="logo-row"><span className="logo-box">{office.logo_url ? <img src={office.logo_url} alt="Company logo" /> : <Icon n="building" s={28} />}</span><div><b>{office.name}</b><p className="muted">PNG, JPG or WebP, up to 1 MB. Square works best.</p><div className="btn-row"><button className="btn sm" onClick={() => logoRef.current.click()} disabled={busy === "logo"}><Icon n="upload" s={15} />Upload logo</button>{office.logo_url && <button className="btn sm" onClick={() => saveOffice({ logo_url: null }, "Logo removed", "logo")}>Remove</button>}</div><input ref={logoRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={logo} /></div></div>
          <p className="muted sm">The name and address are edited under Office location.</p>
        </Card>

        <Card title="Working hours and rules" icon="clock" sub="These drive late, early, half-day and overtime flags">
          <div className="grid2">
            <Field label="Office opens"><input type="time" value={r.open_time} onChange={(e) => setR({ ...r, open_time: e.target.value })} /></Field>
            <Field label="Office closes"><input type="time" value={r.close_time} onChange={(e) => setR({ ...r, close_time: e.target.value })} /></Field>
            <Field label="Late after (grace, minutes)" hint="Check-in later than opening + grace is marked late."><input type="number" min="0" max="180" value={r.grace_min} onChange={num("grace_min", 0, 180)} /></Field>
            <Field label="Early leave allowance (minutes)" hint="Checking out this much before closing is not flagged."><input type="number" min="0" max="180" value={r.early_grace_min} onChange={num("early_grace_min", 0, 180)} /></Field>
            <Field label="Minimum hours for a full day"><input type="number" step="0.5" min="0" max="16" value={r.min_hours} onChange={num("min_hours", 0, 16)} /></Field>
            <div />
            <div className="toggle span2"><div><b>Half day below minimum hours</b><p className="muted">Days shorter than the minimum count as half a day.</p></div><Switch on={r.half_day_enabled} onChange={(v) => setR({ ...r, half_day_enabled: v })} label="Half day" /></div>
            <div className="toggle span2"><div><b>Track overtime</b><p className="muted">Hours beyond the office day are reported as overtime.</p></div><Switch on={r.overtime_enabled} onChange={(v) => setR({ ...r, overtime_enabled: v })} label="Overtime" /></div>
          </div>
          <div className="foot-a"><button className="btn primary" onClick={saveRules} disabled={busy === "rules"}>{busy === "rules" ? "Saving…" : "Save working rules"}</button></div>
        </Card>

        <Card title="Working days" icon="cal" sub="Days that are not ticked are weekly offs">
          <div className="daypick">{DAYS.map(([n, l]) => <button key={n} className={!off.includes(n) ? "on" : ""} aria-pressed={!off.includes(n)} onClick={() => setOff(off.includes(n) ? off.filter((x) => x !== n) : [...off, n])}>{l}</button>)}</div>
          <p className="muted sm">Public holidays are managed under <button className="link inline" onClick={() => go("leave")}>Leave and holidays</button>, where you can import a CSV or Excel list.</p>
          <div className="foot-a"><button className="btn primary" onClick={() => off.length >= 7 ? toast("At least one day must be a working day.", "bad") : saveOffice({ weekly_off: [...off].sort() }, "Working days", "days")} disabled={busy === "days"}>Save working days</button></div>
        </Card>

        <Card title="Leave types and allowances" icon="file" sub="Days per year. Use 0 for no limit.">
          <div className="lt">{lt.map((x, i) => <div key={x.key || i} className="lt-row"><input aria-label="Leave type name" value={x.name} maxLength={30} onChange={(e) => setLt(lt.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)))} /><input aria-label="Days per year" type="number" min="0" max="365" value={x.days} onChange={(e) => setLt(lt.map((y, j) => (j === i ? { ...y, days: e.target.value } : y)))} /><button className="icon-btn" aria-label="Remove leave type" disabled={lt.length <= 1} onClick={() => setLt(lt.filter((_, j) => j !== i))}><Icon n="trash" s={16} /></button></div>)}</div>
          <div className="foot-a between"><button className="btn sm" disabled={lt.length >= 8} onClick={() => setLt([...lt, { key: "", name: "", days: 0 }])}><Icon n="plus" s={15} />Add type</button><button className="btn primary" onClick={saveLeave} disabled={busy === "leave"}>Save leave types</button></div>
        </Card>

        <Card title="Your profile" icon="user" sub={`${me.emp_code} · ${me.role === "super_admin" ? "Super admin" : "HR admin"}`}>
          <div className="logo-row"><Avatar p={me} size={64} ring /><div><b>{me.full_name}</b><p className="muted">{me.email}</p><button className="btn sm" onClick={() => photoRef.current.click()}><Icon n="camera" s={15} />Change photo</button><input ref={photoRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={photo} /></div></div>
          <Field label="Mobile number"><input inputMode="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} /></Field>
          <div className="foot-a"><button className="btn primary" onClick={saveProfile}>Save profile</button></div>
        </Card>

        <Card title="Appearance" icon="sun" sub="Applies on this device">
          <Segmented value={theme.mode} onChange={theme.set} options={[["light", "Light"], ["dark", "Dark"], ["system", "Match device"]]} />
        </Card>

        <Card title="Change password" icon="lock"><ChangePassword /></Card>
        <Card title="Two-step sign-in" icon="shield" sub="Strongly recommended for admins"><Mfa /></Card>

        <Card title="Announcements" icon="megaphone" sub="Post new ones from the Overview page" className="span-all">
          {(anns.data || []).length === 0 ? <p className="muted">No announcements yet.</p> : <ul className="plain">{anns.data.map((a) => <li key={a.id}><b>{a.title}</b> <small className="muted">{fmtDateTime(a.created_at)}</small>{a.body && <p className="muted">{a.body}</p>}</li>)}</ul>}
        </Card>
      </div>
      <div className="foot-a"><button className="btn" onClick={signOut}><Icon n="logout" s={16} />Sign out</button></div>
    </div>
  );
}
