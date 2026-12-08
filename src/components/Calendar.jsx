import { addDays, dow, fmtShort, monthEnd, monthStart, todayStr } from "../lib/dates.js";
import { dayState } from "../lib/rules.js";

const HEAD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export function MonthCal({ month, uid, ctx, onPick, picked }) {
  const first = monthStart(month), last = monthEnd(month), lead = (dow(first) + 6) % 7, today = todayStr();
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(null);
  for (let d = first; d <= last; d = addDays(d, 1)) cells.push(d);
  const LBL = { present: "Present", late: "Late", half: "Half day", leave: "On leave", absent: "Absent", holiday: "Holiday", off: "Weekly off", future: "" };
  return (
    <div className="cal" role="grid" aria-label="Month calendar">
      {HEAD.map((h) => <div key={h} className="cal-h" role="columnheader">{h}</div>)}
      {cells.map((d, i) => {
        if (!d) return <div key={i} className="cal-c empty" />;
        const s = dayState(uid, d, ctx);
        return <button key={d} role="gridcell" className={`cal-c s-${s.state}${d === today ? " today" : ""}${picked === d ? " pick" : ""}`} onClick={() => onPick?.(d)} aria-label={`${fmtShort(d)}: ${LBL[s.state] || "No data"}`}><b>{Number(d.slice(8))}</b><i /></button>;
      })}
    </div>
  );
}
export const CalLegend = () => <ul className="legend cal-leg">{[["present", "Present"], ["late", "Late"], ["half", "Half day"], ["leave", "Leave"], ["absent", "Absent"], ["holiday", "Holiday or off"]].map(([k, l]) => <li key={k}><i className={"dot s-" + k} />{l}</li>)}</ul>;
