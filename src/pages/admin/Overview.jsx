import { useMemo, useState } from "react";
import { supabase } from "../../supabase.js";
import { q, useApp, useEvery, useLoad } from "../../lib/hooks.js";
import { addDays, ago, durLabel, fmtShort, fmtTime, fmtWd3, istMin, timeMin, todayStr, fmtLong } from "../../lib/dates.js";
import { dayKind, dayState, summarize, workedHours } from "../../lib/rules.js";
import { loadAttendance, loadLeaves, makeCtx } from "../../lib/data.js";
import { actionLabel, describe } from "../../lib/labels.js";
import { exportCsv } from "../../lib/export.js";
import { AreaChart, Donut, Legend, StackBars } from "../../components/Charts.jsx";
import { Avatar, Card, Chip, Empty, ErrorBox, Field, Icon, Modal, Spinner, Stat, useToast } from "../../components/ui.jsx";
import { EmployeeForm } from "./EmployeeForm.jsx";

function Announce({ onClose }) {
  const { me } = useApp(); const toast = useToast();
  const [t, setT] = useState(""), [b, setB] = useState(""), [busy, setBusy] = useState(false);
  const send = async (e) => {
    e.preventDefault(); setBusy(true);
    const { error } = await supabase.from("announcements").insert({ title: t.trim(), body: b.trim() || null, created_by: me.id });
    setBusy(false);
    if (error) return toast(error.message, "bad");
    toast("Announcement posted. Staff will see it on their Notifications page."); onClose();
  };
  return (
    <Modal title="Post an announcement" sub="Every employee sees it in their Notifications." onClose={onClose} foot={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" form="ann" disabled={busy || t.trim().length < 3}>{busy ? "Posting…" : "Post announcement"}</button></>}>
      <form id="ann" onSubmit={send} className="stack"><Field label="Title"><input value={t} onChange={(e) => setT(e.target.value)} maxLength={100} autoFocus required /></Field><Field label="Message (optional)"><textarea rows={4} value={b} onChange={(e) => setB(e.target.value)} maxLength={1000} /></Field></form>
    </Modal>
  );
}

export default function Overview() {
  const { me, office, hmap, profiles, go, reloadCore, isAdmin } = useApp();
  const toast = useToast();
  const [modal, setModal] = useState(null);
  const today = todayStr();
  const emps = useMemo(() => profiles.filter((p) => p.role === "employee" && p.active), [profiles]);
  const byId = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);

  const d = useLoad(async () => {
    const from = addDays(today, -29);
    const [attRows, leaves, pendLeave, pendDev, act, fails] = await Promise.all([
      loadAttendance(from, today), loadLeaves(from, today),
      q(supabase.from("leaves").select("*").eq("status", "pending").order("from_date").limit(20)),
      q(supabase.from("device_requests").select("*").eq("status", "pending").order("created_at").limit(20)),
      q(supabase.from("activity_log").select("*").in("severity", ["warning", "alert"]).gte("created_at", addDays(today, -2) + "T00:00:00+05:30").order("created_at", { ascending: false }).limit(8)),
      q(supabase.from("activity_log").select("id", { count: "exact", head: true }).in("severity", ["warning", "alert"]).gte("created_at", today + "T00:00:00+05:30")),
    ]);
    const failCount = (await supabase.from("activity_log").select("id", { count: "exact", head: true }).in("severity", ["warning", "alert"]).gte("created_at", today + "T00:00:00+05:30")).count || 0;
    return { attRows, leaves, pendLeave, pendDev, act, failCount };
  }, [today]);
  useEvery(60000, () => d.reload());

  const view = useMemo(() => {
    if (!d.data) return null;
    const ctx = makeCtx({ attRows: d.data.attRows, leaves: d.data.leaves, office, hmap });
    const kind = dayKind(today, office, hmap);
    const closed = istMin(new Date().toISOString()) >= timeMin(office.close_time || "18:00");
    const st = emps.map((p) => ({ p, ...dayState(p.id, today, ctx) }));
    const n = (f) => st.filter(f).length;
    const present = n((s) => ["present", "late", "half"].includes(s.state)), late = n((s) => s.row?.status === "late");
    const leave = n((s) => s.state === "leave"), absent = n((s) => s.state === "absent");
    const out = n((s) => s.row?.check_out), inNow = st.filter((s) => s.row && !s.row.check_out);
    const eligible = emps.length - leave;
    const rate = kind === "work" && eligible > 0 ? Math.round((present / eligible) * 100) : null;
    const dayCounts = (day) => {
      const k = dayKind(day, office, hmap); const s = emps.map((p) => dayState(p.id, day, ctx));
      const c = (f) => s.filter(f).length;
      const isToday = day === today && !closed;
      return { k, present: c((x) => x.state === "present" || x.state === "half"), late: c((x) => x.state === "late"), leave: c((x) => x.state === "leave"), absent: isToday ? 0 : c((x) => x.state === "absent"), all: c((x) => ["present", "late", "half"].includes(x.state)), onLeave: c((x) => x.state === "leave") };
    };
    const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((day) => ({ day, ...dayCounts(day) }));
    const trend = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29)).map((day) => ({ day, c: dayCounts(day) })).filter((x) => x.c.k === "work" && !(x.day === today && !closed))
      .map(({ day, c }) => ({ label: fmtShort(day), full: fmtShort(day), v: emps.length - c.onLeave > 0 ? Math.round((c.all / (emps.length - c.onLeave)) * 100) : null }));
    const events = d.data.attRows.filter((r) => r.day === today && byId.get(r.user_id)).flatMap((r) => [r.check_out && { t: r.check_out, kind: "out", r }, r.check_in && { t: r.check_in, kind: "in", r }]).filter(Boolean).sort((a, b) => b.t.localeCompare(a.t)).slice(0, 7);
    return { ctx, kind, closed, st, present, late, leave, absent, out, inNow, rate, week, trend, events, spark: week.map((w) => w.all) };
  }, [d.data, emps, office, hmap, today, byId]);

  const decideLeave = async (l, status) => {
    const { error } = await supabase.from("leaves").update({ status }).eq("id", l.id);
    if (error) return toast(error.message, "bad"); toast(`Leave ${status}`); d.reload();
  };
  const decideDev = async (r, approve) => {
    const { error } = await supabase.rpc("decide_device_request", { req: r.id, approve });
    if (error) return toast(error.message, "bad"); toast(approve ? "Device change approved. The employee can now register a new phone." : "Request rejected"); d.reload();
  };

  const hour = Number(new Date(Date.now() + 19800000).toISOString().slice(11, 13));
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  if (d.loading && !d.data) return <Spinner label="Loading overview" />;
  if (d.error && !d.data) return <ErrorBox error={d.error} retry={d.reload} />;
  if (!view) return null;
  const v = view, pend = d.data.pendLeave.length + d.data.pendDev.length;
  const holName = hmap.get(today);

  return (
    <div className="page">
      <section className="hero">
        <div className="hero-t">
          <h1>{greet}, {me.full_name.split(" ")[0]}</h1>
          <p>{v.kind === "holiday" ? `Today is a holiday: ${holName}.` : v.kind === "off" ? "Today is a weekly off." : emps.length === 0 ? "Add your first employee to start tracking attendance." : `${v.present} of ${emps.length} staff are in. ${v.late ? v.late + " arrived late. " : ""}${pend ? pend + " request" + (pend > 1 ? "s" : "") + " waiting for you." : "Nothing is waiting for you."}`}</p>
          <div className="hero-a">
            <button className="btn light" onClick={() => setModal("add")}><Icon n="userPlus" s={17} />Add employee</button>
            <button className="btn ghost-l" onClick={() => setModal("announce")}><Icon n="megaphone" s={17} />Announce</button>
            <button className="btn ghost-l" onClick={() => exportCsv("attendance-" + today, ["Code", "Name", "Department", "Status", "Check-in", "Check-out", "Hours"], v.st.map(({ p, state, row }) => [p.emp_code, p.full_name, p.dept || "", state, fmtTime(row?.check_in), fmtTime(row?.check_out), durLabel(workedHours(row))]))}><Icon n="download" s={17} />Export today</button>
          </div>
        </div>
        <div className="hero-r"><div className="hero-ring" style={{ "--p": v.rate ?? 0 }}><b>{v.rate == null ? "–" : v.rate + "%"}</b><span>in today</span></div></div>
      </section>

      <div className="stats">
        <Stat icon="users" tone="blue" label="Total employees" value={emps.length} sub={`${profiles.filter((p) => p.role !== "employee").length} admins`} onClick={() => go("employees")} />
        <Stat icon="check" tone="teal" label="Present today" value={v.present} spark={v.spark} sub={v.rate == null ? "No working day" : `${v.rate}% attendance`} onClick={() => go("attendance")} />
        <Stat icon="clock" tone="amber" label="Late today" value={v.late} sub={`After ${office.open_time?.slice(0, 5)} + ${office.grace_min} min`} onClick={() => go("attendance")} />
        <Stat icon="ban" tone="rose" label={v.closed ? "Absent today" : "Not in yet"} value={v.kind === "work" ? v.absent : 0} sub={v.kind === "work" ? (v.closed ? "No check-in, no leave" : "Not checked in so far") : "Not a working day"} onClick={() => go("attendance")} />
        <Stat icon="cal" tone="violet" label="On leave" value={v.leave} sub="Approved leave today" onClick={() => go("leave")} />
        <Stat icon="logout" tone="slate" label="Checked out" value={v.out} sub={`${v.inNow.length} still in the office`} />
        <Stat icon="file" tone="amber" label="Leave requests" value={d.data.pendLeave.length} sub="Waiting for a decision" onClick={() => go("leave")} />
        <Stat icon="phone" tone="blue" label="Device requests" value={d.data.pendDev.length} sub="Phone changes to review" onClick={() => go("devices")} />
        <Stat icon="shield" tone="rose" label="Blocked attempts" value={d.data.failCount} sub="Wrong place, phone or PIN today" onClick={() => go("security")} />
        <Stat icon="trend" tone="teal" label="30-day average" value={v.trend.filter((x) => x.v != null).length ? Math.round(v.trend.reduce((a, x) => a + (x.v || 0), 0) / v.trend.filter((x) => x.v != null).length) + "%" : "–"} sub="Across working days" />
      </div>

      <div className="grid-main">
        <Card title="Today at a glance" icon="activity" sub={fmtLong(today)}>
          {v.kind !== "work" ? <Empty icon="sun" title={v.kind === "holiday" ? holName : "Weekly off"} text="No attendance is expected today." /> : (
            <div className="glance">
              <Donut center={`${v.present}/${emps.length}`} sub="in today" parts={[{ k: "present", l: "Present", v: v.present - v.late }, { k: "late", l: "Late", v: v.late }, { k: "leave", l: "On leave", v: v.leave }, { k: "absent", l: v.closed ? "Absent" : "Not in yet", v: v.absent }]} />
              <Legend items={[["present", "Present on time", v.present - v.late], ["late", "Late", v.late], ["leave", "On leave", v.leave], ["absent", v.closed ? "Absent" : "Not in yet", v.absent]]} />
            </div>
          )}
        </Card>
        <Card title="In the office now" icon="pin" sub={`${v.inNow.length} checked in, not yet out`}>
          {v.inNow.length === 0 ? <Empty icon="building" title="Nobody is in right now" text="People appear here when they check in." /> : (
            <ul className="people">{v.inNow.slice(0, 7).map(({ p, row }) => <li key={p.id}><Avatar p={p} size={34} /><div><b>{p.full_name}</b><small>{p.dept || p.title || "Employee"}</small></div><Chip tone={row.status === "late" ? "late" : "present"}>In {fmtTime(row.check_in)}</Chip></li>)}</ul>
          )}
        </Card>
      </div>

      <div className="grid-2">
        <Card title="This week" icon="chart" sub="People per day, last 7 days">
          <StackBars rows={v.week.map((w) => ({ label: fmtWd3(w.day), full: fmtShort(w.day), present: w.k === "work" ? w.present : 0, late: w.k === "work" ? w.late : 0, leave: w.k === "work" ? w.leave : 0, absent: w.k === "work" ? w.absent : 0 }))} />
          <Legend items={[["present", "Present"], ["late", "Late"], ["leave", "On leave"], ["absent", "Absent"]]} />
        </Card>
        <Card title="Attendance trend" icon="trend" sub="Share of staff in, last 30 days (working days)">
          {v.trend.length ? <AreaChart points={v.trend} max={100} /> : <Empty icon="chart" title="Not enough data yet" text="The trend appears after a few working days." />}
        </Card>
      </div>

      <div className="grid-3">
        <Card title="Needs your decision" icon="bell" sub={pend ? `${pend} waiting` : "All clear"}>
          {pend === 0 ? <Empty icon="check" title="Nothing pending" text="Leave and phone-change requests show up here." /> : (
            <ul className="todo">
              {d.data.pendLeave.slice(0, 4).map((l) => <li key={l.id}><Avatar p={byId.get(l.user_id)} size={32} /><div><b>{byId.get(l.user_id)?.full_name}</b><small>{l.type} leave, {fmtShort(l.from_date)}{l.to_date !== l.from_date ? " to " + fmtShort(l.to_date) : ""}</small></div><span className="row-a"><button className="btn sm good" onClick={() => decideLeave(l, "approved")}>Approve</button><button className="btn sm" onClick={() => decideLeave(l, "rejected")}>Reject</button></span></li>)}
              {d.data.pendDev.slice(0, 4).map((r) => <li key={r.id}><Avatar p={byId.get(r.user_id)} size={32} /><div><b>{byId.get(r.user_id)?.full_name}</b><small>New phone: {r.reason || "no reason given"}</small></div><span className="row-a"><button className="btn sm good" onClick={() => decideDev(r, true)}>Approve</button><button className="btn sm" onClick={() => decideDev(r, false)}>Reject</button></span></li>)}
            </ul>
          )}
        </Card>
        <Card title="Recent activity" icon="activity" sub="Latest check-ins and check-outs">
          {v.events.length === 0 ? <Empty icon="clock" title="No check-ins yet today" /> : <ul className="feed">{v.events.map((e, i) => <li key={i}><i className={e.kind} /><div><b>{byId.get(e.r.user_id)?.full_name}</b><small>{e.kind === "in" ? "Checked in" : "Checked out"} · {fmtTime(e.t)}{e.kind === "in" && e.r.status === "late" ? " · late" : ""}</small></div></li>)}</ul>}
        </Card>
        <Card title="Alerts" icon="shield" sub="Warnings from the last 2 days" action={<button className="btn sm" onClick={() => go("security")}>See all</button>}>
          {d.data.act.length === 0 ? <Empty icon="shield" title="No warnings" text="Blocked or suspicious attempts will appear here." /> : <ul className="feed">{d.data.act.slice(0, 5).map((a) => <li key={a.id}><i className="warn" /><div><b>{actionLabel(a.action)}</b><small>{byId.get(a.target || a.actor)?.full_name || "Someone"}{describe(a) ? " · " + describe(a) : ""} · {ago(a.created_at)}</small></div></li>)}</ul>}
        </Card>
      </div>

      <Card title="Team today" icon="users" sub={`${emps.length} employees`} pad={false} action={<button className="btn sm" onClick={() => go("attendance")}>Open attendance</button>}>
        {emps.length === 0 ? <Empty icon="userPlus" title="No employees yet" text="Add your first employee to get started." action={<button className="btn primary" onClick={() => setModal("add")}>Add employee</button>} /> : (
          <div className="table-wrap"><table className="tbl"><thead><tr><th>Employee</th><th>Status</th><th>Check-in</th><th>Check-out</th><th className="hide-sm">Hours</th><th className="hide-sm">Month</th></tr></thead><tbody>
            {v.st.slice(0, 10).map(({ p, state, row, leave }) => { const s = summarize(p.id, today.slice(0, 8) + "01", today, v.ctx); return (
              <tr key={p.id}><td><div className="who"><Avatar p={p} size={32} /><div><b>{p.full_name}</b><small>{p.dept || p.emp_code}</small></div></div></td>
                <td><Chip tone={state}>{{ present: "Present", late: "Late", half: "Half day", leave: "On leave", absent: v.closed ? "Absent" : "Not in yet", holiday: "Holiday", off: "Weekly off" }[state]}</Chip></td>
                <td>{fmtTime(row?.check_in)}</td><td>{fmtTime(row?.check_out)}</td><td className="hide-sm">{durLabel(workedHours(row))}</td><td className="hide-sm">{s.pct == null ? "—" : s.pct + "%"}</td></tr>); })}
          </tbody></table></div>
        )}
      </Card>

      {modal === "add" && <EmployeeForm onClose={() => { setModal(null); d.reload(); }} />}
      {modal === "announce" && <Announce onClose={() => setModal(null)} />}
    </div>
  );
}
