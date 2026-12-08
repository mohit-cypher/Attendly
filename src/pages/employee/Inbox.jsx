import { supabase } from "../../supabase.js";
import { q, useApp, useLoad } from "../../lib/hooks.js";
import { ago, fmtDateTime } from "../../lib/dates.js";
import { Card, Empty, ErrorBox, Icon, PageHead, Spinner, useToast } from "../../components/ui.jsx";

const IC = { attendance: "clock", leave: "file", device: "phone", info: "info" };
export default function Inbox() {
  const toast = useToast(); const { me } = useApp();
  const d = useLoad(async () => {
    const [n, a] = await Promise.all([q(supabase.from("notifications").select("*").eq("user_id", me.id).order("created_at", { ascending: false }).limit(60)), q(supabase.from("announcements").select("*").order("created_at", { ascending: false }).limit(20))]);
    return { n, a };
  }, []);
  const unread = (d.data?.n || []).filter((x) => !x.read);
  const markAll = async () => { const { error } = await supabase.from("notifications").update({ read: true }).eq("user_id", me.id).eq("read", false); if (error) return toast(error.message, "bad"); d.reload(); };
  const mark = async (n) => { if (n.read) return; await supabase.from("notifications").update({ read: true }).eq("id", n.id); d.reload(); };
  if (d.loading && !d.data) return <Spinner />;
  if (d.error && !d.data) return <ErrorBox error={d.error} retry={d.reload} />;
  return (
    <div className="page narrow">
      <PageHead title="Notifications" sub={unread.length ? `${unread.length} unread` : "You are all caught up"} actions={unread.length > 0 && <button className="btn" onClick={markAll}>Mark all as read</button>} />
      <Card title="Announcements" icon="megaphone" pad={false}>{d.data.a.length === 0 ? <Empty icon="megaphone" title="No announcements" /> : <ul className="rows">{d.data.a.map((a) => <li key={a.id}><span className="ic-badge"><Icon n="megaphone" s={17} /></span><div className="grow"><b>{a.title}</b>{a.body && <p>{a.body}</p>}<small>{fmtDateTime(a.created_at)}</small></div></li>)}</ul>}</Card>
      <Card title="For you" icon="bell" pad={false}>{d.data.n.length === 0 ? <Empty icon="bell" title="Nothing yet" text="Check-in confirmations and leave decisions show up here." /> : <ul className="rows">{d.data.n.map((n) => <li key={n.id} className={n.read ? "" : "unread"} onClick={() => mark(n)}><span className="ic-badge"><Icon n={IC[n.kind] || "info"} s={17} /></span><div className="grow"><b>{n.title}</b>{n.body && <p>{n.body}</p>}<small>{ago(n.created_at)}</small></div>{!n.read && <i className="udot" aria-label="Unread" />}</li>)}</ul>}</Card>
    </div>
  );
}
