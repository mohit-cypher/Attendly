import { useMemo, useState } from "react";
import { useApp, useLoad } from "../../lib/hooks.js";
import { addMonths, durLabel, eachDay, fmtLong, fmtMonth, fmtShort, fmtTime, fmtWd3, monthEnd, monthStart, todayStr } from "../../lib/dates.js";
import { dayState, flagsOf, summarize, workedHours, leaveName } from "../../lib/rules.js";
import { loadAttendance, loadLeaves, makeCtx } from "../../lib/data.js";
import { CalLegend, MonthCal } from "../../components/Calendar.jsx";
import { Card, Chip, Empty, ErrorBox, Icon, Spinner } from "../../components/ui.jsx";

const LBL = { present: "Present", late: "Late", half: "Half day", leave: "On leave", absent: "Absent", holiday: "Holiday", off: "Weekly off", future: "Upcoming" };
export default function History() {
  const { me, office, hmap } = useApp();
  const today = todayStr(); const [month, setMonth] = useState(monthStart(today)), [pick, setPick] = useState(null);
  const d = useLoad(async () => { const [attRows, leaves] = await Promise.all([loadAttendance(month, monthEnd(month), me.id), loadLeaves(month, monthEnd(month), me.id)]); return { attRows, leaves }; }, [month]);
  const ctx = useMemo(() => (d.data ? makeCtx({ ...d.data, office, hmap }) : null), [d.data, office, hmap]);
  const sum = ctx ? summarize(me.id, month, monthEnd(month), ctx) : null;
  const days = ctx ? eachDay(month, monthEnd(month) > today ? today : monthEnd(month)).reverse() : [];
  const sel = pick && ctx ? { day: pick, ...dayState(me.id, pick, ctx) } : null;
  return (
    <div className="page">
      <div className="month-nav"><button className="icon-btn" onClick={() => { setMonth(addMonths(month, -1)); setPick(null); }} aria-label="Previous month"><Icon n="chevL" /></button><h2>{fmtMonth(month)}</h2><button className="icon-btn" disabled={month >= monthStart(today)} onClick={() => { setMonth(addMonths(month, 1)); setPick(null); }} aria-label="Next month"><Icon n="chevR" /></button></div>
      {d.loading && !d.data ? <Spinner /> : d.error ? <ErrorBox error={d.error} retry={d.reload} /> : <>
        <div className="stats s4"><div className="mini"><b>{sum.present}</b><span>Present</span></div><div className="mini"><b>{sum.late}</b><span>Late</span></div><div className="mini"><b>{sum.absent}</b><span>Absent</span></div><div className="mini"><b>{sum.pct == null ? "–" : sum.pct + "%"}</b><span>Attendance</span></div></div>
        <div className="grid-2">
          <Card><MonthCal month={month} uid={me.id} ctx={ctx} onPick={setPick} picked={pick} /><CalLegend />
            {sel && <div className="pick-box"><b>{fmtLong(sel.day)}</b><div><Chip tone={sel.state}>{LBL[sel.state]}{sel.state === "holiday" ? ": " + hmap.get(sel.day) : ""}{sel.leave ? " · " + leaveName(office, sel.leave.type) : ""}</Chip></div>{sel.row && <p>In {fmtTime(sel.row.check_in)} · Out {fmtTime(sel.row.check_out)} · {durLabel(workedHours(sel.row))}</p>}{sel.row?.source && sel.row.source !== "app" && <p className="muted">Updated by your admin{sel.row.remarks ? ": " + sel.row.remarks : ""}</p>}</div>}
          </Card>
          <Card title="Day by day" pad={false}>
            {days.length === 0 ? <Empty icon="cal" title="Nothing this month yet" /> : <ul className="rows slim scroll">{days.map((day) => { const s = dayState(me.id, day, ctx); if (s.state === "future") return null; const f = s.flags || {}; return <li key={day}><div className="date-tile"><b>{day.slice(8)}</b><span>{fmtWd3(day)}</span></div><div className="grow"><b>{LBL[s.state]}{s.state === "holiday" ? ": " + hmap.get(day) : ""}</b><small>{s.row ? `${fmtTime(s.row.check_in)} to ${fmtTime(s.row.check_out)} · ${durLabel(workedHours(s.row))}` : s.leave ? leaveName(office, s.leave.type) : " "}{f.missed ? " · no check-out" : ""}{s.row?.source && s.row.source !== "app" ? " · edited by admin" : ""}</small></div><Chip tone={s.state} dot>{f.late ? f.lateMin + " min late" : LBL[s.state]}</Chip></li>; })}</ul>}
          </Card>
        </div></>}
    </div>
  );
}
