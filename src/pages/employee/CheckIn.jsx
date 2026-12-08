import { useEffect, useRef, useState } from "react";
import { supabase } from "../../supabase.js";
import { callFn, deviceSecret, getPosition, q, useApp, useLoad } from "../../lib/hooks.js";
import { fmtTime, todayStr, fmtLong, durLabel } from "../../lib/dates.js";
import { dayKind, workedHours } from "../../lib/rules.js";
import { DEVICE_COLS } from "../../lib/data.js";
import { DEVICE_ERR } from "../../lib/labels.js";
import { Card, ErrorBox, Icon, PinPad, Spinner } from "../../components/ui.jsx";

const devLabel = () => { const u = navigator.userAgent; return /iPhone/.test(u) ? "iPhone" : /iPad/.test(u) ? "iPad" : /Android/.test(u) ? "Android phone" : /Windows/.test(u) ? "Windows computer" : /Mac/.test(u) ? "Mac" : "This device"; };
const geoMsg = (e) => (e?.code === 1 ? "Location access is blocked. Allow location for this site in your browser settings, then try again." : e?.code === 3 ? "Finding your location took too long. Move near a window and try again." : e?.message === "unsupported" ? "This browser cannot share its location." : "Your location could not be found. Turn on GPS and try again.");

function Check({ state, title, text }) {
  return <li className={"chk " + state}><span>{state === "ok" ? <Icon n="check" s={16} /> : state === "bad" ? <Icon n="x" s={16} /> : state === "wait" ? <i className="spin sm" /> : <i className="dotc" />}</span><div><b>{title}</b>{text && <small>{text}</small>}</div></li>;
}

export default function CheckIn() {
  const { me, office, hmap, go } = useApp();
  const today = todayStr();
  const d = useLoad(async () => {
    const [dev, att] = await Promise.all([q(supabase.from("devices").select(DEVICE_COLS).eq("user_id", me.id).eq("status", "active").maybeSingle()), q(supabase.from("attendance").select("*").eq("user_id", me.id).eq("day", today).maybeSingle())]);
    return { dev, att };
  }, [today]);
  const [vf, setVf] = useState({ step: "idle" }), [pin, setPin] = useState(""), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false), [ok, setOk] = useState(null), [shake, setShake] = useState(0);
  const started = useRef(false);

  const att = d.data?.att, hasDev = !!d.data?.dev;
  const action = !att ? "in" : !att.check_out ? "out" : null;
  const kind = dayKind(today, office, hmap);

  const verify = async () => {
    setVf({ step: "verifying" }); setMsg("");
    let pos;
    try { pos = await getPosition(); } catch (e) { return setVf({ step: "fail", dev: null, loc: false, text: geoMsg(e) }); }
    const r = await callFn("mark-attendance", { action: "precheck", device: deviceSecret(), lat: pos.latitude, lng: pos.longitude, acc: pos.accuracy });
    if (r?.ok) return setVf({ step: "ready", dist: r.distance_m, acc: Math.round(pos.accuracy) });
    const e = r?.error;
    setVf({ step: "fail", dev: e === "device" || e === "no_device" ? false : true, loc: ["outside", "accuracy", "location"].includes(e) ? false : e === "device" ? null : true, dist: r?.distance_m, text: e === "outside" ? `You are about ${r.distance_m} m from the office. You need to be within ${office.radius_m} m.` : DEVICE_ERR[e] || e || "Could not verify." });
  };
  useEffect(() => { if (d.data && hasDev && action && !started.current) { started.current = true; verify(); } }, [d.data]); // eslint-disable-line

  const submit = async () => {
    setBusy(true); setMsg("");
    let pos; try { pos = await getPosition(); } catch (e) { setBusy(false); return setMsg(geoMsg(e)); }
    const r = await callFn("mark-attendance", { action, pin, device: deviceSecret(), lat: pos.latitude, lng: pos.longitude, acc: pos.accuracy });
    setBusy(false);
    if (r?.ok) { setOk(r); d.reload(); return; }
    setPin(""); setShake((s) => s + 1); setMsg(DEVICE_ERR[r?.error] || r?.error || "Something went wrong.");
    if (["device", "outside", "accuracy", "location"].includes(r?.error)) verify();
  };
  const register = async () => {
    setBusy(true); setMsg("");
    const r = await callFn("mark-attendance", { action: "register", pin, device: deviceSecret(), label: devLabel() });
    setBusy(false);
    if (r?.ok) { setPin(""); started.current = false; return d.reload(); }
    setPin(""); setShake((s) => s + 1); setMsg(DEVICE_ERR[r?.error] || r?.error || "Could not register.");
  };

  if (d.loading && !d.data) return <Spinner />;
  if (d.error && !d.data) return <ErrorBox error={d.error} retry={d.reload} />;

  if (ok) return (
    <div className="page narrow"><Card className="success"><div className="big-check"><Icon n="check" s={40} /></div><h2>{ok.action === "in" ? "You are checked in" : "You are checked out"}</h2><p className="time">{fmtTime(ok.server_time)}</p><p className="muted">{ok.action === "in" ? (ok.status === "late" ? "Marked as late. The office opens at " + office.open_time?.slice(0, 5) + "." : "On time. Have a good day.") : `You worked ${ok.hours} hours today.`}</p><button className="btn primary lg" onClick={() => go("home")}>Back to home</button></Card></div>
  );

  return (
    <div className="page narrow">
      <div className="ci-head"><p>{fmtLong(today)}</p><h1>{!hasDev ? "Register this phone" : action === "in" ? "Check in" : action === "out" ? "Check out" : "All done for today"}</h1></div>

      {!hasDev ? (
        <Card className="ci-card">
          <div className="alert info"><Icon n="phone" /><p>Attendance can only be marked from one phone that belongs to you. Register this phone once, using your PIN. If you get a new phone later, ask your admin to approve a change.</p></div>
          <PinPad key={shake} value={pin} onChange={setPin} disabled={busy} />
          {msg && <div className="alert bad" role="alert"><Icon n="alert" /><p>{msg}</p></div>}
          <button className="btn primary lg block" disabled={pin.length !== 6 || busy} onClick={register}>{busy ? "Registering…" : "Register this phone"}</button>
          <p className="muted center sm">Enter the 6-digit PIN your admin gave you. Forgot it? Ask your admin to reset it.</p>
        </Card>
      ) : !action ? (
        <Card className="ci-card center"><div className="big-check"><Icon n="check" s={36} /></div><h2>You have checked out</h2><p className="muted">In {fmtTime(att.check_in)} · Out {fmtTime(att.check_out)} · {durLabel(workedHours(att))}</p><button className="btn lg" onClick={() => go("history")}>See my attendance</button></Card>
      ) : (
        <Card className="ci-card">
          {kind !== "work" && <div className="alert info"><Icon n="info" /><p>{kind === "holiday" ? `Today is a holiday (${hmap.get(today)}).` : "Today is a weekly off."} You can still check in if you are working.</p></div>}
          <ul className="checks">
            <Check state={vf.step === "verifying" ? "wait" : vf.step === "idle" ? "idle" : vf.dev === false ? "bad" : vf.dev === null ? "idle" : "ok"} title="Your registered phone" text={vf.step === "fail" && vf.dev === false ? vf.text : vf.step === "ready" ? "Recognised" : ""} />
            <Check state={vf.step === "verifying" ? "wait" : vf.step === "idle" ? "idle" : vf.loc === false ? "bad" : vf.step === "ready" ? "ok" : "idle"} title="At the office" text={vf.step === "ready" ? `${vf.dist} m from the office (GPS ±${vf.acc} m)` : vf.step === "fail" && vf.loc === false ? vf.text : "Allow location when your browser asks"} />
            <Check state={pin.length === 6 ? "ok" : "idle"} title="Your PIN" text={vf.step === "ready" ? "Enter your 6-digit PIN below" : ""} />
          </ul>
          {vf.step === "fail" && <div className="btn-row center"><button className="btn" onClick={verify}><Icon n="refresh" s={16} />Check again</button>{vf.dev === false && <button className="btn" onClick={() => go("device")}>Phone help</button>}</div>}
          {vf.step === "idle" && <button className="btn primary lg block" onClick={verify}>Verify my location</button>}
          {vf.step === "ready" && <>
            <PinPad key={shake} value={pin} onChange={setPin} disabled={busy} />
            {msg && <div className="alert bad" role="alert"><Icon n="alert" /><p>{msg}</p></div>}
            <button className="btn primary lg block" disabled={pin.length !== 6 || busy} onClick={submit}>{busy ? "Saving…" : action === "in" ? "Check in" : "Check out"}</button>
          </>}
          {vf.step !== "ready" && msg && <div className="alert bad" role="alert"><Icon n="alert" /><p>{msg}</p></div>}
        </Card>
      )}
    </div>
  );
}
