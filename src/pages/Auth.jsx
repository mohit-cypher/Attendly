import { useEffect, useState } from "react";
import { supabase, configured } from "../supabase.js";
import { Icon, Field, Strength, strongEnough } from "../components/ui.jsx";

const Brand = ({ light }) => <div className={"brand" + (light ? " light" : "")}><span className="brand-mark"><svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true"><path d="M9 17.5l4.5 4.5L23 11" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" /></svg></span><b>Attendly</b></div>;
export { Brand };

function Split({ children, title, sub }) {
  return (
    <main className="auth">
      <aside className="auth-side">
        <Brand light />
        <div className="auth-hero">
          <h1>Attendance you can trust, without the paperwork.</h1>
          <p>Staff check in from their own phone, at the office, with a personal PIN. You see who is in, who is late and who needs a hand, as it happens.</p>
          <ul>
            <li><Icon n="phone" />Locked to one registered phone per person</li>
            <li><Icon n="pin" />Works only inside the office radius</li>
            <li><Icon n="shield" />Every correction is logged with a reason</li>
          </ul>
        </div>
        <div className="auth-foot">Free and private. Your data stays in your own database.</div>
      </aside>
      <section className="auth-main">
        <div className="auth-card">
          <div className="auth-mobile-brand"><Brand /></div>
          <h2>{title}</h2>{sub && <p className="muted">{sub}</p>}
          {children}
        </div>
      </section>
    </main>
  );
}

export function SetupScreen() {
  return (
    <Split title="Almost there" sub="The app cannot find its Supabase settings.">
      <div className="alert warn"><Icon n="alert" /><div><b>Add two settings</b><p>Create a file named <code>.env</code> next to <code>package.json</code> with <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code>, then restart. On Cloudflare Pages, add them as environment variables and redeploy.</p></div></div>
    </Split>
  );
}

export function Login() {
  const [email, setEmail] = useState(""), [pw, setPw] = useState(""), [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), [info, setInfo] = useState(""), [mode, setMode] = useState("in");
  const submit = async (e) => {
    e.preventDefault(); setErr(""); setInfo(""); setBusy(true);
    if (mode === "in") {
      const id = email.trim(); const { error } = await supabase.auth.signInWithPassword({ email: id.includes("@") ? id : id.toLowerCase() + "@staff.attendly.app", password: pw });
      if (error) setErr(/invalid login/i.test(error.message) ? "That email and password do not match. Check them and try again." : /api key/i.test(error.message) ? "The app's Supabase key is wrong. Check VITE_SUPABASE_ANON_KEY." : error.message);
    } else if (!email.includes("@")) {
      setInfo("Staff who sign in with an Employee ID have no email on file. Ask your admin to reset your password: they open your profile, tap Reset password and give you a new temporary password.");
    } else {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin });
      if (error) setErr(/rate/i.test(error.message) ? "Too many emails were sent. Wait a few minutes, or ask your admin to reset your password." : error.message);
      else setInfo("If that email has an account, a reset link is on its way. If nothing arrives in a few minutes, ask your admin to reset your password for you.");
    }
    setBusy(false);
  };
  return (
    <Split title={mode === "in" ? "Welcome back" : "Reset your password"} sub={mode === "in" ? "Sign in to continue." : "Enter your email and we will send you a link. No email on file? Enter your Employee ID to see what to do."}>
      <form onSubmit={submit} className="stack">
        <Field label="Email or Employee ID"><input type="text" autoComplete="username" autoCapitalize="none" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com or ATD-007" autoFocus /></Field>
        {mode === "in" && <Field label="Password"><div className="pw"><input type={show ? "text" : "password"} autoComplete="current-password" required value={pw} onChange={(e) => setPw(e.target.value)} /><button type="button" className="icon-btn" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"}><Icon n="eye" s={17} /></button></div></Field>}
        {err && <div className="alert bad" role="alert"><Icon n="alert" /><p>{err}</p></div>}
        {info && <div className="alert good" role="status"><Icon n="check" /><p>{info}</p></div>}
        <button className="btn primary lg" disabled={busy}>{busy ? "Please wait…" : mode === "in" ? "Sign in" : "Send reset link"}</button>
        <button type="button" className="link" onClick={() => { setMode(mode === "in" ? "reset" : "in"); setErr(""); setInfo(""); }}>{mode === "in" ? "Forgot your password?" : "Back to sign in"}</button>
      </form>
    </Split>
  );
}

export function NewPassword({ onDone, forced }) {
  const [pw, setPw] = useState(""), [pw2, setPw2] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const submit = async (e) => {
    e.preventDefault(); setErr("");
    if (!strongEnough(pw)) return setErr("Use at least 10 characters with upper and lower case letters and a number.");
    if (pw !== pw2) return setErr("The two passwords do not match.");
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) { setBusy(false); return setErr(error.message); }
    if (forced) await supabase.rpc("clear_must_change");
    setBusy(false); onDone();
  };
  return (
    <Split title={forced ? "Choose your own password" : "Set a new password"} sub={forced ? "Your admin gave you a temporary password. Pick one only you know." : "Choose a strong password you have not used elsewhere."}>
      <form onSubmit={submit} className="stack">
        <Field label="New password"><input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus /></Field>
        <Strength pw={pw} />
        <Field label="Repeat password"><input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></Field>
        {err && <div className="alert bad" role="alert"><Icon n="alert" /><p>{err}</p></div>}
        <button className="btn primary lg" disabled={busy}>{busy ? "Saving…" : "Save password"}</button>
        {forced && <button type="button" className="link" onClick={() => supabase.auth.signOut()}>Sign out</button>}
      </form>
    </Split>
  );
}

export function MfaChallenge({ onDone }) {
  const [code, setCode] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false), [factor, setFactor] = useState(null);
  useEffect(() => { supabase.auth.mfa.listFactors().then(({ data }) => setFactor(data?.totp?.[0] || null)); }, []);
  const submit = async (e) => {
    e.preventDefault(); if (!factor) return; setBusy(true); setErr("");
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: code.trim() });
    setBusy(false);
    if (error) setErr("That code is not right or has expired. Try the newest code."); else onDone();
  };
  return (
    <Split title="Two-step check" sub="Open your authenticator app and enter the 6-digit code for Attendly.">
      <form onSubmit={submit} className="stack">
        <Field label="Code"><input inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className="code-in" autoFocus autoComplete="one-time-code" /></Field>
        {err && <div className="alert bad" role="alert"><Icon n="alert" /><p>{err}</p></div>}
        <button className="btn primary lg" disabled={busy || code.length !== 6}>{busy ? "Checking…" : "Verify"}</button>
        <button type="button" className="link" onClick={() => supabase.auth.signOut()}>Sign out</button>
      </form>
    </Split>
  );
}

export function Blocked({ title, text }) {
  return <Split title={title} sub={text}><button className="btn lg" onClick={() => supabase.auth.signOut()}>Sign out</button></Split>;
}
export { configured };
