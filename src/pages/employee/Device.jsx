import { useState } from "react";
import { supabase } from "../../supabase.js";
import { q, useApp, useLoad } from "../../lib/hooks.js";
import { ago, fmtDateTime } from "../../lib/dates.js";
import { DEVICE_COLS } from "../../lib/data.js";
import { Card, Chip, Empty, ErrorBox, Field, Icon, Modal, PageHead, Spinner, useToast } from "../../components/ui.jsx";

export default function Device() {
  const { me, go } = useApp(); const toast = useToast();
  const d = useLoad(async () => {
    const [devs, reqs] = await Promise.all([q(supabase.from("devices").select(DEVICE_COLS).eq("user_id", me.id).order("registered_at", { ascending: false })), q(supabase.from("device_requests").select("*").eq("user_id", me.id).order("created_at", { ascending: false }))]);
    return { devs, reqs };
  }, []);
  const [open, setOpen] = useState(false), [reason, setReason] = useState(""), [busy, setBusy] = useState(false);
  const send = async (e) => {
    e.preventDefault(); setBusy(true);
    const { error } = await supabase.from("device_requests").insert({ user_id: me.id, reason: reason.trim(), status: "pending" });
    setBusy(false); if (error) return toast(error.message, "bad");
    toast("Request sent to your admin"); setOpen(false); setReason(""); d.reload();
  };
  if (d.loading && !d.data) return <Spinner />;
  if (d.error && !d.data) return <ErrorBox error={d.error} retry={d.reload} />;
  const active = d.data.devs.find((x) => x.status === "active"), pending = d.data.reqs.find((r) => r.status === "pending"), old = d.data.devs.filter((x) => x.status !== "active");
  return (
    <div className="page narrow">
      <PageHead title="My device" sub="The one phone you check in from" />
      <Card>
        {active ? <div className="dev-main"><span className="dev-ic"><Icon n="phone" s={26} /></span><div><b>{active.label || "Registered phone"}</b><p className="muted">Registered {fmtDateTime(active.registered_at)}{active.last_seen ? ` · last used ${ago(active.last_seen)}` : ""}</p></div><Chip tone="good">Active</Chip></div>
          : <Empty icon="phone" title="No phone registered" text="Register the phone you will use every day. It only takes your PIN." action={<button className="btn primary" onClick={() => go("checkin")}>Register this phone</button>} />}
        {active && !pending && <div className="foot-a"><button className="btn" onClick={() => setOpen(true)}>Got a new phone? Request a change</button></div>}
        {pending && <div className="alert warn"><Icon n="clock" /><div><b>Change request sent {ago(pending.created_at)}</b><p>Your admin will approve it. After that, open Check in on the new phone and register it.</p></div></div>}
        {d.data.reqs.find((r) => r.status === "approved" && !active) && <div className="alert good"><Icon n="check" /><p>Your change was approved. Open Check in on your new phone to register it.</p></div>}
      </Card>
      <Card title="History" icon="clock" pad={false}>
        {old.length === 0 && d.data.reqs.length === 0 ? <Empty icon="clock" title="No history yet" /> : <ul className="rows slim">
          {old.map((x) => <li key={x.id}><div className="grow"><b>{x.label || "Phone"}</b><small>Released {fmtDateTime(x.revoked_at)}{x.revoke_reason ? " · " + x.revoke_reason : ""}</small></div><Chip tone="mute">Released</Chip></li>)}
          {d.data.reqs.map((r) => <li key={r.id}><div className="grow"><b>Change request</b><small>{fmtDateTime(r.created_at)}{r.reason ? " · " + r.reason : ""}</small></div><Chip tone={r.status}>{r.status}</Chip></li>)}</ul>}
      </Card>
      {open && <Modal title="Request a device change" sub="Your admin must approve this before you can use a new phone." onClose={() => setOpen(false)} foot={<><button className="btn" onClick={() => setOpen(false)}>Cancel</button><button className="btn primary" form="dr" disabled={busy || reason.trim().length < 3}>{busy ? "Sending…" : "Send request"}</button></>}>
        <form id="dr" onSubmit={send}><Field label="Why do you need a new phone?"><textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="e.g. Old phone broke" autoFocus /></Field></form></Modal>}
    </div>
  );
}
