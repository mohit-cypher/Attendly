import { addDays, durLabel, eachDay, fmtDate, fmtDateTime, fmtTime, fmtWd3, hoursBetween, minLabel, todayStr } from "./dates.js";
import { actionLabel, describe } from "./labels.js";
import { dayState, flagsOf, leaveName, leaveDays, summarize, workedHours } from "./rules.js";

export const REPORTS = [
  ["daily", "Daily attendance", "Everyone's status and times for one day", "cal"],
  ["monthly", "Monthly summary", "Days present, late, absent and attendance % per employee", "chart"],
  ["employee", "Employee-wise detail", "Day-by-day record for one employee", "user"],
  ["department", "Department-wise", "Attendance rate for each department", "building"],
  ["late", "Late arrivals", "Every late check-in with minutes late", "clock"],
  ["early", "Early check-outs", "Check-outs before closing time", "logout"],
  ["absent", "Absentees", "Working days with no check-in and no leave", "ban"],
  ["missed", "Missed check-outs", "Days with a check-in but no check-out", "alert"],
  ["hours", "Working hours and overtime", "Total hours worked and overtime per employee", "trend"],
  ["leave", "Leave", "Leave requests with decision and days", "file"],
  ["device", "Device changes", "Device change requests and decisions", "phone"],
  ["corrections", "Manual corrections", "Attendance corrected by admins, with reasons", "edit"],
  ["security", "Location and security failures", "Blocked or suspicious attempts", "shield"],
];
export const reportTitle = (k) => REPORTS.find((r) => r[0] === k)?.[1] || "Report";

// ctx: {profiles, att(Map), attRows, leaves, hmap, office, requests, audit, activity, from, to, today}
export function buildReport(kind, c, o) {
  const { from, to } = o, today = c.today || todayStr(), end = to > today ? today : to;
  const emps = c.profiles.filter((p) => p.role === "employee" && (o.dept === "all" || p.dept === o.dept) && (o.emp === "all" || p.id === o.emp)).sort((a, b) => a.full_name.localeCompare(b.full_name));
  const ids = new Set(emps.map((p) => p.id)), byId = new Map(c.profiles.map((p) => [p.id, p]));
  const name = (id) => byId.get(id)?.full_name || "Unknown", code = (id) => byId.get(id)?.emp_code || "";
  const dept = (id) => byId.get(id)?.dept || "";
  const stateText = { present: "Present", late: "Late", half: "Half day", leave: "On leave", absent: "Absent", holiday: "Holiday", off: "Weekly off", future: "" };
  const inRange = (d) => d >= from && d <= to;
  const loc = (r) => (r?.in_dist_m != null ? `${r.in_dist_m} m` : "");
  let columns = [], rows = [], note = "";

  switch (kind) {
    case "daily": {
      const day = from;
      columns = ["Code", "Name", "Department", "Status", "Check-in", "Check-out", "Hours", "Distance", "Remarks"];
      rows = emps.map((p) => { const s = dayState(p.id, day, c); return [p.emp_code, p.full_name, p.dept || "", stateText[s.state], fmtTime(s.row?.check_in), fmtTime(s.row?.check_out), durLabel(workedHours(s.row)), loc(s.row), s.row?.remarks || ""]; });
      break;
    }
    case "monthly": {
      columns = ["Code", "Name", "Department", "Present", "Late", "Half day", "Leave", "Absent", "Hours", "Attendance %"];
      rows = emps.map((p) => { const s = summarize(p.id, from, to, c); return [p.emp_code, p.full_name, p.dept || "", s.present, s.late, s.half, s.leave, s.absent, Math.round(s.hours * 10) / 10, s.pct == null ? "" : s.pct]; });
      break;
    }
    case "employee": {
      columns = ["Date", "Day", "Status", "Check-in", "Check-out", "Hours", "Late (min)", "Distance", "Remarks"];
      for (const p of emps.slice(0, 1)) for (const d of eachDay(from, end)) { const s = dayState(p.id, d, c); const f = s.flags || {}; rows.push([fmtDate(d), fmtWd3(d), stateText[s.state] + (s.leave ? " · " + leaveName(c.office, s.leave.type) : ""), fmtTime(s.row?.check_in), fmtTime(s.row?.check_out), durLabel(workedHours(s.row)), f.lateMin || "", loc(s.row), s.row?.remarks || ""]); }
      if (!emps.length) note = "Choose an employee.";
      break;
    }
    case "department": {
      const depts = [...new Set(emps.map((p) => p.dept || "No department"))].sort();
      columns = ["Department", "Employees", "Present", "Late", "Leave", "Absent", "Attendance %"];
      rows = depts.map((d) => { const m = emps.filter((p) => (p.dept || "No department") === d); const t = { present: 0, late: 0, leave: 0, absent: 0, expected: 0, half: 0 }; m.forEach((p) => { const s = summarize(p.id, from, to, c); for (const k of Object.keys(t)) t[k] += s[k]; }); return [d, m.length, t.present, t.late, t.leave, t.absent, t.expected ? Math.round(((t.present + t.half * 0.5) / t.expected) * 100) : ""]; });
      break;
    }
    case "late": {
      columns = ["Date", "Code", "Name", "Department", "Check-in", "Minutes late"];
      rows = c.attRows.filter((r) => ids.has(r.user_id) && inRange(r.day) && r.status === "late").sort((a, b) => b.day.localeCompare(a.day)).map((r) => [fmtDate(r.day), code(r.user_id), name(r.user_id), dept(r.user_id), fmtTime(r.check_in), flagsOf(r, c.office).lateMin]);
      break;
    }
    case "early": {
      columns = ["Date", "Code", "Name", "Department", "Check-out", "Minutes early"];
      rows = c.attRows.filter((r) => ids.has(r.user_id) && inRange(r.day)).map((r) => [r, flagsOf(r, c.office)]).filter(([, f]) => f.early).sort((a, b) => b[0].day.localeCompare(a[0].day)).map(([r, f]) => [fmtDate(r.day), code(r.user_id), name(r.user_id), dept(r.user_id), fmtTime(r.check_out), f.earlyMin]);
      break;
    }
    case "absent": {
      columns = ["Date", "Day", "Code", "Name", "Department"];
      for (const d of eachDay(from, end)) for (const p of emps) if (dayState(p.id, d, c).state === "absent") rows.push([fmtDate(d), fmtWd3(d), p.emp_code, p.full_name, p.dept || ""]);
      break;
    }
    case "missed": {
      columns = ["Date", "Code", "Name", "Department", "Check-in"];
      rows = c.attRows.filter((r) => ids.has(r.user_id) && inRange(r.day) && r.check_in && !r.check_out && r.day < today).sort((a, b) => b.day.localeCompare(a.day)).map((r) => [fmtDate(r.day), code(r.user_id), name(r.user_id), dept(r.user_id), fmtTime(r.check_in)]);
      break;
    }
    case "hours": {
      columns = ["Code", "Name", "Department", "Days worked", "Total hours", "Average per day", "Overtime hours"];
      rows = emps.map((p) => { const s = summarize(p.id, from, to, c); return [p.emp_code, p.full_name, p.dept || "", s.worked, Math.round(s.hours * 10) / 10, s.worked ? durLabel(s.hours / s.worked) : "", Math.round(s.ot * 10) / 10]; });
      break;
    }
    case "leave": {
      columns = ["Code", "Name", "Type", "From", "To", "Working days", "Reason", "Status", "Decided by", "Decided on"];
      rows = c.leaves.filter((l) => ids.has(l.user_id) && l.from_date <= to && l.to_date >= from).sort((a, b) => b.from_date.localeCompare(a.from_date)).map((l) => [code(l.user_id), name(l.user_id), leaveName(c.office, l.type), fmtDate(l.from_date), fmtDate(l.to_date), leaveDays(l, c.office, c.hmap), l.reason || "", l.status, l.decided_by ? name(l.decided_by) : "", fmtDate(l.decided_at?.slice(0, 10))]);
      break;
    }
    case "device": {
      columns = ["Requested", "Code", "Name", "Reason", "Status", "Decided by", "Decided on"];
      rows = (c.requests || []).filter((r) => ids.has(r.user_id) && inRange(r.created_at.slice(0, 10))).sort((a, b) => b.created_at.localeCompare(a.created_at)).map((r) => [fmtDateTime(r.created_at), code(r.user_id), name(r.user_id), r.reason || "", r.status, r.decided_by ? name(r.decided_by) : "", r.decided_at ? fmtDateTime(r.decided_at) : ""]);
      break;
    }
    case "corrections": {
      columns = ["When", "Employee", "Date", "Corrected by", "Before", "After", "Reason"];
      const t = (x) => (x ? `${fmtTime(x.check_in)} – ${fmtTime(x.check_out)}${x.status ? " (" + x.status + ")" : ""}` : "No record");
      rows = (c.audit || []).filter((a) => inRange(a.day)).sort((a, b) => b.created_at.localeCompare(a.created_at)).map((a) => [fmtDateTime(a.created_at), name(a.user_id), fmtDate(a.day), name(a.admin_id), t(a.before), t(a.after), a.reason || ""]);
      break;
    }
    case "security": {
      columns = ["When", "Employee", "Event", "Details"];
      rows = (c.activity || []).filter((a) => inRange(a.created_at.slice(0, 10)) && (a.severity === "warning" || a.severity === "critical")).sort((a, b) => b.created_at.localeCompare(a.created_at)).map((a) => [fmtDateTime(a.created_at), name(a.target || a.actor), actionLabel(a.action), describe(a)]);
      break;
    }
    default: break;
  }
  return { columns, rows, note };
}
export { addDays, hoursBetween, minLabel };
