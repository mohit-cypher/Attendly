import { useMemo, useState } from "react";
import { supabase } from "../../supabase.js";
import { useApp, useLoad } from "../../lib/hooks.js";
import { addDays, fmtShort, todayStr } from "../../lib/dates.js";
import { leaveBalance, leaveDays, leaveName, leaveTypes } from "../../lib/rules.js";
import { loadLeaves } from "../../lib/data.js";
import { Card, Chip, Confirm, Empty, ErrorBox, Field, Icon, Modal, PageHead, Spinner, useToast } from "../../components/ui.jsx";

export default function Leave() {
  const { me, office, hmap } = useApp(); const toast = useToast();
  const today = todayStr(), year = Number(today.slice(0, 4));
  const d = useLoad(() => loadLeaves(year - 1 + "-01-01", year + 1 + "-12-31", me.id), []);
  const [open, setOpen] = useState(false), [cancel, setCancel] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const types = leaveTypes(office);
  const [f, setF] = useState({ type: types[0].key, from_date: today, to_date: today, reason: "" });
  const bal = useMemo(() => (d.data ? leaveBalance(d.data, me.id, office, hmap, year) : []), [d.data, office, hmap, me.id, year]);
  const days = f.to_date >= f.from_date ? leaveDays({ from_date: f.from_date, to_date: f.to_date }, office, hmap) : 0;
  const b = bal.find((x) => x.key === f.type);

  const submit = async (e) => {
    e.preventDefault(); setErr("");
    if (f.to_date < f.from_date) return setErr("The end date cannot be before the start date.");
    if (f.from_date < addDays(today, -30)) return setErr("Leave can only be requested for the last 30 days or later.");
    if (days === 0) return setErr("Those dates are all holidays or weekly offs, so no leave is needed.");
    if ((d.data || []).some((l) => ["pending", "approved"].includes(l.status) && l.from_date <= f.to_date && l.to_date >= f.from_date)) return setErr("You already have leave that overlaps these dates.");
    if (f.reason.trim().length < 3) return setErr("Add a short reason so your admin can decide.");
    setBusy(true);
    const { error } = await supabase.from("leaves").insert({ user_id: me.id, type: f.type, from_date: f.from_date, to_date: f.to_date, reason: f.reason.trim(), status: "pending" });
    setBusy(false); if (error) return setErr(error.message);
    toast("Leave request sent"); setOpen(false); setF({ ...f, reason: "" }); d.reload();
  };
  const doCancel = async () => { setBusy(true); const { error } = await supabase.from("leaves").update({ status: "cancelled" }).eq("id", cancel.id); setBusy(false); setCancel(null); if (error) return toast(error.message, "bad"); toast("Request cancelled"); d.reload(); };
  const list = [...(d.data || [])].sort((a, b) => b.from_date.localeCompare(a.from_date));

  return (
    <div className="page">
      <PageHead title="Leave" sub={`Balances for ${year}`} actions={<button className="btn primary" onClick={() => setOpen(true)}><Icon n="plus" s={16} />Request leave</button>} />
      {d.loading && !d.data ? <Spinner /> : d.error ? <ErrorBox error={d.error} retry={d.reload} /> : <>
        <div className="bal-cards">{bal.map((x) => <div key={x.key} className="bal-card"><span>{x.name}</span><b>{x.days > 0 ? x.left : x.used}</b><small>{x.days > 0 ? `of ${x.days} days left` : "days taken"}{x.pending > 0 ? ` · ${x.pending} pending` : ""}</small>{x.days > 0 && <div className="meter slim"><i style={{ width: Math.min(100, (x.used / x.days) * 100) + "%" }} /></div>}</div>)}</div>
        <Card title="My requests" icon="file" pad={false}>
          {list.length === 0 ? <Empty icon="cal" title="No leave requests yet" text="Request leave and your admin is notified straight away." action={<button className="btn primary" onClick={() => setOpen(true)}>Request leave</button>} /> :
            <ul className="rows">{list.map((l) => <li key={l.id}><div className="grow"><b>{leaveName(office, l.type)}</b><small>{fmtShort(l.from_date)}{l.to_date !== l.from_date ? " to " + fmtShort(l.to_date) : ""} · {leaveDays(l, office, hmap)} working day{leaveDays(l, office, hmap) === 1 ? "" : "s"}</small>{l.reason && <p className="muted">{l.reason}</p>}{l.admin_note && <p className="note">Admin: {l.admin_note}</p>}</div><span className="row-r"><Chip tone={l.status}>{l.status}</Chip>{l.status === "pending" && <button className="btn sm" onClick={() => setCancel(l)}>Cancel</button>}</span></li>)}</ul>}
        </Card></>}
      {open && <Modal title="Request leave" onClose={() => setOpen(false)} foot={<><button className="btn" onClick={() => setOpen(false)}>Cancel</button><button className="btn primary" form="lv" disabled={busy}>{busy ? "Sending…" : "Send request"}</button></>}>
        <form id="lv" onSubmit={submit} className="stack">
          <Field label="Type"><select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{types.map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}</select></Field>
          <div className="grid2"><Field label="From"><input type="date" value={f.from_date} onChange={(e) => setF({ ...f, from_date: e.target.value, to_date: e.target.value > f.to_date ? e.target.value : f.to_date })} /></Field><Field label="To"><input type="date" value={f.to_date} min={f.from_date} onChange={(e) => setF({ ...f, to_date: e.target.value })} /></Field></div>
          <p className="muted">{days} working day{days === 1 ? "" : "s"}{b && b.days > 0 ? ` · you have ${b.left} ${b.name.toLowerCase()} days left` : ""}{b && b.days > 0 && days > b.left ? ". This is more than your balance, your admin may treat the extra as unpaid." : ""}</p>
          <Field label="Reason"><textarea rows={3} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} maxLength={300} /></Field>
          {err && <div className="alert bad" role="alert"><Icon n="alert" /><p>{err}</p></div>}
        </form></Modal>}
      {cancel && <Confirm title="Cancel this request?" text={`${leaveName(office, cancel.type)}, ${fmtShort(cancel.from_date)}${cancel.to_date !== cancel.from_date ? " to " + fmtShort(cancel.to_date) : ""}`} confirm="Cancel request" danger busy={busy} onNo={() => setCancel(null)} onYes={doCancel} />}
    </div>
  );
}
