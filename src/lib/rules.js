import { addDays, dow, eachDay, hoursBetween, istMin, timeMin, todayStr, dayOf } from "./dates.js";

export const DEFAULT_LEAVE_TYPES = [
  { key: "casual", name: "Casual leave", days: 12 },
  { key: "sick", name: "Sick leave", days: 8 },
  { key: "unpaid", name: "Unpaid leave", days: 0 },
];

export const holidayMap = (list = []) => new Map(list.map((h) => [h.day, h.name]));
export const weeklyOff = (o) => (o?.weekly_off?.length || o?.weekly_off?.length === 0 ? o.weekly_off : [0]);
export const dayKind = (day, o, hmap) => (hmap.has(day) ? "holiday" : weeklyOff(o).includes(dow(day)) ? "off" : "work");
export const leaveTypes = (o) => (Array.isArray(o?.leave_types) && o.leave_types.length ? o.leave_types : DEFAULT_LEAVE_TYPES);
export const leaveName = (o, key) => leaveTypes(o).find((t) => t.key === key)?.name || (key ? key[0].toUpperCase() + key.slice(1) : "");

export const workedHours = (r) => hoursBetween(r?.check_in, r?.check_out);
export const shiftHours = (o) => Math.max(0, (timeMin(o?.close_time || "18:00") - timeMin(o?.open_time || "09:00")) / 60);

// Rule flags for one attendance row
export function flagsOf(r, o) {
  if (!r?.check_in) return {};
  const h = workedHours(r), today = todayStr();
  const late = r.status === "late";
  const lateMin = late ? Math.max(0, istMin(r.check_in) - timeMin(o?.open_time || "09:00")) : 0;
  const earlyMin = r.check_out ? Math.max(0, timeMin(o?.close_time || "18:00") - (o?.early_grace_min || 0) - istMin(r.check_out)) : 0;
  const early = !!r.check_out && earlyMin > 0;
  const missed = !r.check_out && r.day < today;
  const half = !!(o?.half_day_enabled && h != null && h < Number(o.min_hours || 0));
  const short = h != null && h < Number(o?.min_hours || 0);
  const overtime = o?.overtime_enabled && h != null ? Math.max(0, h - shiftHours(o)) : 0;
  return { late, lateMin, early, earlyMin: early ? earlyMin : 0, missed, half, short, overtime };
}

// Approved leave covering a day for a user
export const leaveOn = (leaves, uid, day) => leaves.find((l) => l.user_id === uid && l.status === "approved" && l.from_date <= day && l.to_date >= day);

// State of one person on one day: present | late | half | leave | absent | holiday | off | future
export function dayState(uid, day, ctx) {
  const row = ctx.att.get(`${uid}|${day}`);
  const kind = dayKind(day, ctx.office, ctx.hmap);
  if (row) {
    const f = flagsOf(row, ctx.office);
    const state = f.half ? "half" : row.status === "late" ? "late" : "present";
    return { state, row, kind, flags: f };
  }
  const lv = leaveOn(ctx.leaves, uid, day);
  if (day > (ctx.today || todayStr())) return { state: lv ? "leave" : "future", kind, leave: lv };
  if (lv) return { state: "leave", kind, leave: lv };
  if (kind === "holiday") return { state: "holiday", kind };
  if (kind === "off") return { state: "off", kind };
  return { state: "absent", kind };
}

export const attMap = (rows) => new Map(rows.map((r) => [`${r.user_id}|${r.day}`, r]));

// Working days (not weekly off / holiday) in a range
export const workingDays = (from, to, o, hmap) => eachDay(from, to).filter((d) => dayKind(d, o, hmap) === "work");

// Working days covered by a leave request
export const leaveDays = (l, o, hmap) => workingDays(l.from_date, l.to_date, o, hmap).length;

// Leave balance for a user per type for a year
export function leaveBalance(leaves, uid, o, hmap, year) {
  return leaveTypes(o).map((t) => {
    const used = leaves
      .filter((l) => l.user_id === uid && l.type === t.key && l.status === "approved" && String(l.from_date).startsWith(String(year)))
      .reduce((a, l) => a + leaveDays(l, o, hmap), 0);
    const pending = leaves
      .filter((l) => l.user_id === uid && l.type === t.key && l.status === "pending" && String(l.from_date).startsWith(String(year)))
      .reduce((a, l) => a + leaveDays(l, o, hmap), 0);
    return { ...t, used, pending, left: t.days > 0 ? Math.max(0, t.days - used) : null };
  });
}

// Summary for one person across a range
export function summarize(uid, from, to, ctx) {
  const today = ctx.today || todayStr();
  const end = to > today ? today : to;
  let present = 0, late = 0, half = 0, leave = 0, absent = 0, early = 0, hours = 0, ot = 0, missed = 0, worked = 0;
  for (const d of eachDay(from, end)) {
    const s = dayState(uid, d, ctx);
    if (s.state === "present") present++;
    else if (s.state === "late") { present++; late++; }
    else if (s.state === "half") { half++; if (s.row.status === "late") late++; }
    else if (s.state === "leave") leave++;
    else if (s.state === "absent") absent++;
    if (s.flags?.early) early++;
    if (s.flags?.missed) missed++;
    if (s.row) { const h = workedHours(s.row); if (h != null) { hours += h; worked++; } ot += s.flags?.overtime || 0; }
  }
  const expected = present + half + absent; // days that count toward attendance rate (leave excluded)
  const pct = expected ? Math.round(((present + half * 0.5) / expected) * 100) : null;
  return { present, late, half, leave, absent, early, missed, hours, ot, worked, pct, expected };
}

export const isRealEmployee = (p) => p.role === "employee";
export { addDays, dayOf };
