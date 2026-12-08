import { useMemo, useState } from "react";
import { supabase } from "../../supabase.js";
import { fetchAll, useApp, useLoad } from "../../lib/hooks.js";
import { addDays, ago, fmtDateTime, todayStr } from "../../lib/dates.js";
import { CATS, actionCat, actionLabel, describe } from "../../lib/labels.js";
import { exportCsv } from "../../lib/export.js";
import { Avatar, Card, Chip, Empty, ErrorBox, Icon, PageHead, Pager, Spinner, Stat, Tabs } from "../../components/ui.jsx";

export default function Security() {
  const { profiles } = useApp();
  const [cat, setCat] = useState("all"), [sev, setSev] = useState("all"), [emp, setEmp] = useState("all"), [days, setDays] = useState(14), [page, setPage] = useState(0), [tab, setTab] = useState("alerts");
  const byId = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);
  const d = useLoad(() => fetchAll((a, b) => supabase.from("activity_log").select("*").gte("created_at", addDays(todayStr(), -days) + "T00:00:00+05:30").order("created_at", { ascending: false }).range(a, b)), [days]);
  const rows = d.data || [];
  const who = (a) => byId.get(a.target || a.actor);

  // Alerts: roll the raw events up into things an admin can act on
  const alerts = useMemo(() => {
    const m = new Map();
    for (const a of rows.filter((x) => ["wrong_pin", "pin_locked", "unregistered_device_attempt", "outside_radius", "location_invalid", "location_accuracy"].includes(x.action))) {
      const k = `${a.target || a.actor}|${a.action === "wrong_pin" || a.action === "pin_locked" ? "pin" : a.action === "unregistered_device_attempt" ? "device" : "loc"}`;
      const e = m.get(k) || { uid: a.target || a.actor, type: k.split("|")[1], n: 0, last: a.created_at };
      e.n++; if (a.created_at > e.last) e.last = a.created_at; m.set(k, e);
    }
    return [...m.values()].sort((a, b) => b.last.localeCompare(a.last));
  }, [rows]);
  const T = { pin: ["key", "Wrong PIN attempts", "Someone may be guessing a PIN. Reset it if this is not the employee."], device: ["phone", "Check-ins from an unregistered phone", "Possible buddy punching or a new phone that was not approved."], loc: ["pin", "Blocked by location", "Tried to check in outside the office radius or with a weak GPS signal."] };

  const list = rows.filter((a) => (cat === "all" || actionCat(a.action) === cat) && (sev === "all" || (sev === "warn" ? a.severity !== "info" : a.severity === "info")) && (emp === "all" || (a.target || a.actor) === emp || a.actor === emp));
  const size = 20, pages = Math.ceil(list.length / size), shown = list.slice(page * size, page * size + size);
  const count = (f) => rows.filter(f).length;

  return (
    <div className="page">
      <PageHead title="Security and activity" sub="What happened in the app, and anything that looks wrong" actions={<select value={days} onChange={(e) => { setDays(Number(e.target.value)); setPage(0); }} aria-label="Period"><option value={1}>Last 24 hours</option><option value={7}>Last 7 days</option><option value={14}>Last 14 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></select>} />
      <div className="stats s4">
        <Stat icon="key" tone="rose" label="Wrong PIN attempts" value={count((a) => a.action === "wrong_pin")} sub={`${count((a) => a.action === "pin_locked")} lockouts`} />
        <Stat icon="phone" tone="amber" label="Unregistered phone" value={count((a) => a.action === "unregistered_device_attempt")} sub="Attempts blocked" />
        <Stat icon="pin" tone="blue" label="Location blocks" value={count((a) => ["outside_radius", "location_invalid", "location_accuracy"].includes(a.action))} sub="Outside radius or weak GPS" />
        <Stat icon="edit" tone="violet" label="Manual corrections" value={count((a) => a.action === "attendance_corrected")} sub="Edits by admins" />
      </div>
      <Tabs value={tab} onChange={setTab} tabs={[["alerts", "Needs attention", alerts.length], ["log", "Activity log"]]} />
      {d.loading && !d.data ? <Spinner /> : d.error ? <ErrorBox error={d.error} retry={d.reload} /> : tab === "alerts" ? (
        <Card pad={false}>{alerts.length === 0 ? <Empty icon="shield" title="Nothing suspicious" text="No wrong PINs, unknown phones or location blocks in this period." /> : <ul className="rows">{alerts.map((a) => { const [ic, t, h] = T[a.type]; return <li key={a.uid + a.type}><Avatar p={byId.get(a.uid)} size={40} /><div className="grow"><b>{byId.get(a.uid)?.full_name || "Unknown"}</b><small>{t} · {a.n} time{a.n === 1 ? "" : "s"} · last {ago(a.last)}</small><p className="muted">{h}</p></div><Chip tone={a.n >= 5 ? "bad" : "warn"}><Icon n={ic} s={13} /></Chip></li>; })}</ul>}</Card>
      ) : (
        <Card pad={false} action={<button className="btn sm" onClick={() => exportCsv("activity-log", ["When", "Who", "Event", "Details", "Severity"], list.map((a) => [fmtDateTime(a.created_at), who(a)?.full_name || "", actionLabel(a.action), describe(a), a.severity]))}><Icon n="download" s={15} />CSV</button>}>
          <div className="toolbar">
            <select value={cat} onChange={(e) => { setCat(e.target.value); setPage(0); }} aria-label="Category">{CATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            <select value={sev} onChange={(e) => { setSev(e.target.value); setPage(0); }} aria-label="Severity"><option value="all">Any severity</option><option value="warn">Warnings only</option><option value="info">Routine only</option></select>
            <select value={emp} onChange={(e) => { setEmp(e.target.value); setPage(0); }} aria-label="Person"><option value="all">Everyone</option>{profiles.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}</select>
          </div>
          {shown.length === 0 ? <Empty icon="activity" title="No activity matches" /> : <div className="table-wrap"><table className="tbl"><thead><tr><th>When</th><th>Who</th><th>Event</th><th className="hide-sm">Details</th></tr></thead><tbody>{shown.map((a) => <tr key={a.id}><td className="nowrap">{fmtDateTime(a.created_at)}</td><td>{who(a)?.full_name || "—"}{a.actor && a.actor !== (a.target || a.actor) && <small className="muted"> by {byId.get(a.actor)?.full_name}</small>}</td><td><Chip tone={a.severity === "info" ? "mute" : a.severity === "alert" ? "bad" : "warn"}>{actionLabel(a.action)}</Chip></td><td className="hide-sm">{describe(a)}</td></tr>)}</tbody></table></div>}
          <Pager page={page} pages={pages} onPage={setPage} total={list.length} size={size} />
        </Card>)}
    </div>
  );
}
