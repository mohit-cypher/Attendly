import { useMemo, useState } from "react";
import { supabase } from "../../supabase.js";
import { fetchAll, q, useApp, useLoad } from "../../lib/hooks.js";
import { ago, fmtDateTime } from "../../lib/dates.js";
import { DEVICE_COLS } from "../../lib/data.js";
import { Avatar, Card, Chip, Empty, ErrorBox, Field, Icon, Modal, PageHead, Spinner, Tabs, useToast } from "../../components/ui.jsx";

export default function Devices() {
  const { profiles } = useApp(); const toast = useToast();
  const [tab, setTab] = useState("requests"), [revoke, setRevoke] = useState(null), [reason, setReason] = useState(""), [busy, setBusy] = useState(false);
  const byId = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);
  const d = useLoad(async () => {
    const [devices, reqs] = await Promise.all([fetchAll((a, b) => supabase.from("devices").select(DEVICE_COLS).order("registered_at", { ascending: false }).range(a, b)), q(supabase.from("device_requests").select("*").order("created_at", { ascending: false }).limit(300))]);
    return { devices, reqs };
  }, []);
  const decide = async (r, approve) => {
    setBusy(true); const { error } = await supabase.rpc("decide_device_request", { req: r.id, approve }); setBusy(false);
    if (error) return toast(error.message, "bad");
    toast(approve ? "Approved. The old phone is released and the employee can register a new one." : "Request rejected"); d.reload();
  };
  const doRevoke = async () => {
    setBusy(true); const { error } = await supabase.rpc("revoke_device", { dev: revoke.id, p_reason: reason.trim() }); setBusy(false);
    if (error) return toast(error.message, "bad");
    toast("Phone revoked. The employee can no longer check in from it."); setRevoke(null); setReason(""); d.reload();
  };
  if (d.loading && !d.data) return <Spinner />;
  if (d.error && !d.data) return <ErrorBox error={d.error} retry={d.reload} />;
  const { devices, reqs } = d.data;
  const pending = reqs.filter((r) => r.status === "pending"), active = devices.filter((x) => x.status === "active");
  const withDev = new Set(active.map((x) => x.user_id)), without = profiles.filter((p) => p.role === "employee" && p.active && !withDev.has(p.id));
  const nm = (id) => byId.get(id)?.full_name || "Unknown";

  return (
    <div className="page">
      <PageHead title="Devices" sub="Each employee checks in from one registered phone" />
      <div className="stats s3">
        <div className="mini"><b>{active.length}</b><span>Registered phones</span></div><div className="mini"><b>{pending.length}</b><span>Waiting for approval</span></div><div className="mini"><b>{without.length}</b><span>Employees without a phone</span></div>
      </div>
      <Tabs value={tab} onChange={setTab} tabs={[["requests", "Requests", pending.length], ["phones", "Registered phones"], ["none", "No phone", without.length], ["history", "History"]]} />
      <Card pad={false}>
        {tab === "requests" && (pending.length === 0 ? <Empty icon="phone" title="No requests waiting" text="When someone gets a new phone, their request appears here." /> : <ul className="rows">{pending.map((r) => <li key={r.id}><Avatar p={byId.get(r.user_id)} size={40} /><div className="grow"><b>{nm(r.user_id)}</b><small>Asked {ago(r.created_at)} · {fmtDateTime(r.created_at)}</small><p>{r.reason || "No reason given"}</p></div><span className="row-a"><button className="btn good" disabled={busy} onClick={() => decide(r, true)}>Approve</button><button className="btn" disabled={busy} onClick={() => decide(r, false)}>Reject</button></span></li>)}</ul>)}
        {tab === "phones" && (active.length === 0 ? <Empty icon="phone" title="No phones registered yet" text="Employees register their own phone the first time they open Check in." /> : <div className="table-wrap"><table className="tbl"><thead><tr><th>Employee</th><th>Phone</th><th>Registered</th><th>Last used</th><th /></tr></thead><tbody>{active.map((x) => <tr key={x.id}><td><div className="who"><Avatar p={byId.get(x.user_id)} size={32} /><div><b>{nm(x.user_id)}</b><small>{byId.get(x.user_id)?.emp_code}</small></div></div></td><td>{x.label || "Phone"}</td><td>{fmtDateTime(x.registered_at)}</td><td>{x.last_seen ? fmtDateTime(x.last_seen) : "Never"}</td><td className="act"><button className="btn sm danger-o" onClick={() => { setRevoke(x); setReason(""); }}><Icon n="ban" s={15} />Revoke</button></td></tr>)}</tbody></table></div>)}
        {tab === "none" && (without.length === 0 ? <Empty icon="check" title="Everyone has a phone registered" /> : <ul className="rows">{without.map((p) => <li key={p.id}><Avatar p={p} size={36} /><div className="grow"><b>{p.full_name}</b><small>{p.emp_code} · {p.dept || "No department"}</small></div><Chip tone="warn">Cannot check in yet</Chip></li>)}</ul>)}
        {tab === "history" && (() => {
          const ev = [...devices.map((x) => ({ t: x.registered_at, who: x.user_id, text: `Registered ${x.label || "a phone"}`, tone: "good" })), ...devices.filter((x) => x.revoked_at).map((x) => ({ t: x.revoked_at, who: x.user_id, text: `Phone revoked${x.revoke_reason ? ": " + x.revoke_reason : ""}${x.revoked_by ? " (by " + nm(x.revoked_by) + ")" : ""}`, tone: "bad" })), ...reqs.filter((r) => r.status !== "pending").map((r) => ({ t: r.decided_at || r.created_at, who: r.user_id, text: `Change request ${r.status}${r.decided_by ? " by " + nm(r.decided_by) : ""}${r.reason ? ". Reason given: " + r.reason : ""}`, tone: r.status === "approved" ? "good" : "mute" }))].sort((a, b) => (b.t || "").localeCompare(a.t || ""));
          return ev.length === 0 ? <Empty icon="clock" title="Nothing yet" /> : <ul className="rows">{ev.slice(0, 100).map((e, i) => <li key={i}><Avatar p={byId.get(e.who)} size={32} /><div className="grow"><b>{nm(e.who)}</b><small>{e.text}</small></div><span className="muted sm">{fmtDateTime(e.t)}</span></li>)}</ul>;
        })()}
      </Card>
      {revoke && <Modal title="Revoke this phone?" sub={`${nm(revoke.user_id)} · ${revoke.label || "Phone"}`} onClose={() => setRevoke(null)} foot={<><button className="btn" onClick={() => setRevoke(null)}>Cancel</button><button className="btn danger" disabled={busy || reason.trim().length < 3} onClick={doRevoke}>{busy ? "Revoking…" : "Revoke phone"}</button></>}>
        <p className="muted">They will not be able to check in until they register a phone again. Use this for a lost or stolen phone.</p>
        <Field label="Reason"><input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={120} placeholder="e.g. Phone lost" autoFocus /></Field>
      </Modal>}
    </div>
  );
}
