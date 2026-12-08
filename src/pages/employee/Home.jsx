import { useMemo } from "react";
import { supabase } from "../../supabase.js";
import { q, useApp, useEvery, useLoad } from "../../lib/hooks.js";
import { addDays, durLabel, eachDay, fmtLong, fmtShort, fmtTime, fmtWd3, monthStart, todayStr, weekStart, ago } from "../../lib/dates.js";
import { dayKind, dayState, leaveBalance, summarize, workedHours } from "../../lib/rules.js";
import { loadAttendance, loadLeaves, makeCtx } from "../../lib/data.js";
import { Card, Chip, Empty, ErrorBox, Icon, Spinner, Stat } from "../../components/ui.jsx";

export default function Home() {
  const { me, office, hmap, holidays, go } = useApp();
  const today = todayStr(), ms = monthStart(today);
  const d = useLoad(async () => {
    const [att, leaves, ann] = await Promise.all([loadAttendance(addDays(today, -60), today, me.id), loadLeaves(today.slice(0, 4) + "-01-01", today.slice(0, 4) + "-12-31", me.id), q(supabase.from("announcements").select("*").order("created_at", { ascending: false }).limit(3))]);
    return { att, leaves, ann };
  }, [today]);
  useEvery(60000, () => d.reload());
  const v = useMemo(() => {
    if (!d.data) return null;
    const ctx = makeCtx({ attRows: d.data.att, leaves: d.data.leaves, office, hmap });
    const now = dayState(me.id, today, ctx), kind = dayKind(today, office, hmap);
    const sum = summarize(me.id, ms, today, ctx);
    const wk = eachDay(weekStart(today), addDays(weekStart(today), 6)).map((day) => ({ day, ...dayState(me.id, day, ctx) }));
    return { ctx, now, kind, sum, wk, bal: leaveBalance(d.data.leaves, me.id, office, hmap, Number(today.slice(0, 4))) };
  }, [d.data, office, hmap, today, ms, me.id]);
  if (d.loading && !d.data) return <Spinner />;
  if (d.error && !d.data) return <ErrorBox error={d.error} retry={d.reload} />;
  const row = v.now.row, done = row?.check_out, inn = row && !row.check_out;
  const upcoming = holidays.filter((h) => h.day >= today).slice(0, 3);
  const hr = Number(new Date(Date.now() + 19800000).toISOString().slice(11, 13));

  return (
    <div className="page">
      <section className={"hero emp-hero" + (inn ? " in" : done ? " done" : "")}>
        <div className="hero-t">
          <p className="hero-kicker">{fmtLong(today)}</p>
          <h1>{hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening"}, {me.full_name.split(" ")[0]}</h1>
          <p>{v.kind === "holiday" ? `Today is a holiday: ${hmap.get(today)}. Enjoy the day.` : v.kind === "off" ? "Today is your weekly off." : v.now.state === "leave" ? "You are on approved leave today." : done ? `You worked ${durLabel(workedHours(row))} today. See you tomorrow.` : inn ? `You checked in at ${fmtTime(row.check_in)}${row.status === "late" ? " (late)" : ""}. Remember to check out before you leave.` : `Office opens at ${office.open_time?.slice(0, 5)}. Check in once you are at the office.`}</p>
          {v.kind === "work" && v.now.state !== "leave" && !done && <button className="btn light lg" onClick={() => go("checkin")}><Icon n={inn ? "logout" : "login"} s={19} />{inn ? "Check out" : "Check in"}</button>}
        </div>
        <div className="today-box"><div><small>In</small><b>{fmtTime(row?.check_in)}</b></div><div><small>Out</small><b>{fmtTime(row?.check_out)}</b></div><div><small>Hours</small><b>{inn ? "Running" : durLabel(workedHours(row))}</b></div></div>
      </section>

      <Card title="This week" icon="cal">
        <div className="week">{v.wk.map((w) => <div key={w.day} className={"wd s-" + w.state + (w.day === today ? " today" : "")}><small>{fmtWd3(w.day)}</small><b>{Number(w.day.slice(8))}</b><i title={w.state} /></div>)}</div>
      </Card>

      <div className="stats s4">
        <Stat icon="check" tone="teal" label="Days present" value={v.sum.present} sub="This month" />
        <Stat icon="clock" tone="amber" label="Late arrivals" value={v.sum.late} sub="This month" />
        <Stat icon="ban" tone="rose" label="Absent" value={v.sum.absent} sub="Working days missed" />
        <Stat icon="trend" tone="blue" label="Attendance" value={v.sum.pct == null ? "–" : v.sum.pct + "%"} sub="This month" />
      </div>

      <div className="grid-2">
        <Card title="Leave balance" icon="file" action={<button className="btn sm" onClick={() => go("leave")}>Apply</button>}>
          <div className="bal">{v.bal.map((b) => <div key={b.key}><b>{b.days > 0 ? b.left : b.used}</b><span>{b.name}{b.days > 0 ? ` left of ${b.days}` : " taken"}</span>{b.pending > 0 && <em>{b.pending} pending</em>}</div>)}</div>
        </Card>
        <Card title="Upcoming holidays" icon="sun">{upcoming.length === 0 ? <Empty icon="cal" title="No holidays added" text="Your admin has not added upcoming holidays yet." /> : <ul className="rows slim">{upcoming.map((h) => <li key={h.day}><div className="date-tile"><b>{h.day.slice(8)}</b><span>{fmtShort(h.day).slice(3)}</span></div><div className="grow"><b>{h.name}</b></div></li>)}</ul>}</Card>
      </div>

      {d.data.ann.length > 0 && <Card title="From your admin" icon="megaphone" action={<button className="btn sm" onClick={() => go("inbox")}>All</button>}><ul className="plain">{d.data.ann.map((a) => <li key={a.id}><b>{a.title}</b> <small className="muted">{ago(a.created_at)}</small>{a.body && <p className="muted">{a.body}</p>}</li>)}</ul></Card>}
    </div>
  );
}
