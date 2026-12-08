import { useMemo, useState } from "react";
import { supabase } from "../../supabase.js";
import { fetchAll, useApp, useLoad } from "../../lib/hooks.js";
import { addDays, durLabel, eachDay, fmtDate, fmtDateTime, fmtShort, fmtTime, fmtWd3, istIso, monthEnd, monthStart, timeInput, todayStr, fmtMonth, addMonths } from "../../lib/dates.js";
import { dayState, flagsOf, summarize, workedHours } from "../../lib/rules.js";
import { loadAttendance, loadLeaves, makeCtx } from "../../lib/data.js";
import { exportCsv, exportXlsx } from "../../lib/export.js";
import { Avatar, Card, Chip, Empty, ErrorBox, Field, Icon, Modal, PageHead, Pager, Segmented, Spinner, Tabs, useToast } from "../../components/ui.jsx";

const LABEL = { present: "Present", late: "Late", half: "Half day", leave: "On leave", absent: "Absent", holiday: "Holiday", off: "Weekly off", future: "" };

function Correct({ person, day, row, profiles, onClose, onDone }) {
  const toast = useToast();
  const emps = profiles.filter((p) => p.role === "employee" && p.active);
  const [uid, setUid] = useState(person?.id || emps[0]?.id || ""), [dy, setDy] = useState(day || todayStr());
  const [cin, setCin] = useState(timeInput(row?.check_in)), [cout, setCout] = useState(timeInput(row?.check_out));
  const [status, setStatus] = useState(""), [remarks, setRemarks] = useState(row?.remarks || ""), [reason, setReason] = useState(""), [remove, setRemove] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const fixed = !!person;
  const submit = async (e) => {
    e.preventDefault(); setErr("");
    if (reason.trim().length < 5) return setErr("Write a reason of at least a few words. It is kept in the audit trail.");
    if (!remove && !cin) return setErr("Enter a check-in time, or choose to remove the record.");
    if (cout && cin && cout <= cin) return setErr("Check-out must be after check-in.");
    setBusy(true);
    const { error } = await supabase.rpc("admin_set_attendance", { p_user: uid, p_day: dy, p_in: remove || !cin ? null : istIso(dy, cin), p_out: remove || !cout ? null : istIso(dy, cout), p_status: status || null, p_remarks: remarks || null, p_reason: reason.trim() });
    setBusy(false);
    if (error) return setErr(error.message);
    toast(remove ? "Record removed" : "Attendance saved. The employee has been notified."); onDone(); onClose();
  };
  return (
    <Modal title={row ? "Correct attendance" : "Add attendance"} sub="Every change is saved in the audit trail with your name and reason." onClose={onClose} wide
      foot={<><button className="btn" onClick={onClose}>Cancel</button><button className={"btn " + (remove ? "danger" : "primary")} form="corr" disabled={busy}>{busy ? "Saving…" : remove ? "Remove record" : "Save"}</button></>}>
      <form id="corr" onSubmit={submit} className="grid2">
        <Field label="Employee"><select value={uid} onChange={(e) => setUid(e.target.value)} disabled={fixed}>{emps.map((p) => <option key={p.id} value={p.id}>{p.full_name} ({p.emp_code})</option>)}</select></Field>
        <Field label="Date"><input type="date" value={dy} max={todayStr()} onChange={(e) => setDy(e.target.value)} disabled={fixed} /></Field>
        <Field label="Check-in time"><input type="time" value={cin} onChange={(e) => setCin(e.target.value)} disabled={remove} /></Field>
        <Field label="Check-out time"><input type="time" value={cout} onChange={(e) => setCout(e.target.value)} disabled={remove} /></Field>
        <Field label="Status" hint="Leave on automatic to apply the late rule."><select value={status} onChange={(e) => setStatus(e.target.value)} disabled={remove}><option value="">Automatic</option><option value="present">Present</option><option value="late">Late</option></select></Field>
        <Field label="Remarks (optional)"><input value={remarks} onChange={(e) => setRemarks(e.target.value)} maxLength={120} disabled={remove} /></Field>
        <Field label="Reason for this change" className="span2" hint="Required. For example: phone battery died, forgot to check out."><textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} /></Field>
        {row && <label className="check span2"><input type="checkbox" checked={remove} onChange={(e) => setRemove(e.target.checked)} />Remove this record entirely</label>}
        {err && <div className="alert bad span2" role="alert"><Icon n="alert" /><p>{err}</p></div>}
      </form>
    </Modal>
  );
}

export default function Attendance() {
  const { profiles, office, hmap, go } = useApp();
  const today = todayStr(), toast = useToast();
  const [mode, setMode] = useState("day"), [date, setDate] = useState(today), [month, setMonth] = useState(monthStart(today));
  const [dept, setDept] = useState("all"), [status, setStatus] = useState("all"), [uid, setUid] = useState(""), [page, setPage] = useState(0), [corr, setCorr] = useState(null);
  const emps = useMemo(() => profiles.filter((p) => p.role === "employee").sort((a, b) => a.full_name.localeCompare(b.full_name)), [profiles]);
  const byId = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);
  const depts = [...new Set(emps.map((p) => p.dept).filter(Boolean))].sort();
  const from = mode === "day" ? date : month, to = mode === "day" ? date : monthEnd(month);
  const selEmp = uid || emps[0]?.id;

  const d = useLoad(async () => {
    if (mode === "audit") {
      return { audit: await fetchAll((a, b) => supabase.from("attendance_audit").select("*").order("created_at", { ascending: false }).range(a, b)), attRows: [], leaves: [] };
    }
    const [attRows, leaves] = await Promise.all([loadAttendance(from, to), loadLeaves(from, to)]);
    return { attRows, leaves, audit: [] };
  }, [mode, from, to]);
  const ctx = d.data ? makeCtx({ attRows: d.data.attRows, leaves: d.data.leaves, office, hmap }) : null;

  const dayRows = useMemo(() => {
    if (!ctx || mode !== "day") return [];
    return emps.filter((p) => (dept === "all" || p.dept === dept) && (p.active || ctx.att.has(`${p.id}|${date}`))).map((p) => ({ p, ...dayState(p.id, date, ctx) })).filter((r) => status === "all" || r.state === status || (status === "flag" && (r.flags?.early || r.flags?.missed)));
  }, [ctx, mode, emps, dept, status, date]);

  const empRows = useMemo(() => (ctx && mode === "employee" && selEmp ? eachDay(from, to > today ? today : to).reverse().map((day) => ({ day, ...dayState(selEmp, day, ctx) })) : []), [ctx, mode, selEmp, from, to, today]);
  const deptRows = useMemo(() => {
    if (!ctx || mode !== "dept") return [];
    return [...new Set(emps.map((p) => p.dept || "No department"))].sort().map((name) => {
      const m = emps.filter((p) => p.active && (p.dept || "No department") === name); const t = { present: 0, late: 0, half: 0, leave: 0, absent: 0, expected: 0 };
      m.forEach((p) => { const s = summarize(p.id, from, to, ctx); for (const k of Object.keys(t)) t[k] += s[k]; });
      return { name, n: m.length, ...t, pct: t.expected ? Math.round(((t.present + t.half * 0.5) / t.expected) * 100) : null };
    });
  }, [ctx, mode, emps, from, to]);

  const exportRows = () => {
    if (mode === "day") return [["Code", "Name", "Department", "Status", "Check-in", "Check-out", "Hours", "Distance (m)", "Remarks"], dayRows.map(({ p, state, row }) => [p.emp_code, p.full_name, p.dept || "", LABEL[state], fmtTime(row?.check_in), fmtTime(row?.check_out), durLabel(workedHours(row)), row?.in_dist_m ?? "", row?.remarks || ""])];
    if (mode === "employee") return [["Date", "Day", "Status", "Check-in", "Check-out", "Hours"], empRows.filter((r) => r.state !== "future").map((r) => [fmtDate(r.day), fmtWd3(r.day), LABEL[r.state], fmtTime(r.row?.check_in), fmtTime(r.row?.check_out), durLabel(workedHours(r.row))])];
    return [["Department", "Employees", "Present", "Late", "Leave", "Absent", "Attendance %"], deptRows.map((r) => [r.name, r.n, r.present, r.late, r.leave, r.absent, r.pct ?? ""])];
  };
  const name = `attendance-${mode}-${from}`;
  const isDay = mode === "day";
  const pageSize = 12, pages = Math.ceil(dayRows.length / pageSize);
  const shown = isDay ? dayRows.slice(page * pageSize, page * pageSize + pageSize) : [];

  const stateTone = (s) => s;
  return (
    <div className="page">
      <PageHead title="Attendance" sub="Who came, when, and from where" actions={<>
        <button className="btn" onClick={() => setCorr({})}><Icon n="plus" s={16} />Add entry</button>
        {mode !== "audit" && <><button className="btn" onClick={() => { const [c, r] = exportRows(); exportCsv(name, c, r); }}><Icon n="download" s={16} />CSV</button><button className="btn" onClick={async () => { const [c, r] = exportRows(); await exportXlsx(name, c, r); }}><Icon n="sheet" s={16} />Excel</button></>}
      </>} />
      <Tabs value={mode} onChange={(m) => { setMode(m); setPage(0); }} tabs={[["day", "By day"], ["employee", "By employee"], ["dept", "By department"], ["audit", "Audit trail"]]} />
      <Card pad={false}>
        {mode !== "audit" && (
          <div className="toolbar">
            {isDay ? <>
              <div className="date-nav"><button className="icon-btn" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day"><Icon n="chevL" s={16} /></button><input type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Date" /><button className="icon-btn" disabled={date >= today} onClick={() => setDate(addDays(date, 1))} aria-label="Next day"><Icon n="chevR" s={16} /></button></div>
              <button className="btn sm" onClick={() => setDate(today)}>Today</button>
              <select value={dept} onChange={(e) => { setDept(e.target.value); setPage(0); }} aria-label="Department"><option value="all">All departments</option>{depts.map((x) => <option key={x}>{x}</option>)}</select>
              <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }} aria-label="Status"><option value="all">Any status</option><option value="present">Present</option><option value="late">Late</option><option value="half">Half day</option><option value="leave">On leave</option><option value="absent">Absent</option><option value="flag">Early or missed check-out</option></select>
            </> : <>
              <div className="date-nav"><button className="icon-btn" onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month"><Icon n="chevL" s={16} /></button><b className="mlabel">{fmtMonth(month)}</b><button className="icon-btn" disabled={month >= monthStart(today)} onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month"><Icon n="chevR" s={16} /></button></div>
              {mode === "employee" && <select value={selEmp || ""} onChange={(e) => setUid(e.target.value)} aria-label="Employee">{emps.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}</select>}
            </>}
          </div>)}
        {d.loading && !d.data ? <Spinner /> : d.error ? <ErrorBox error={d.error} retry={d.reload} /> : <>
          {isDay && (dayRows.length === 0 ? <Empty icon="clock" title="No records match" text={emps.length ? "Try another date or clear the filters." : "Add employees to see attendance here."} /> : <>
            <div className="table-wrap"><table className="tbl"><thead><tr><th>Employee</th><th>Status</th><th>Check-in</th><th>Check-out</th><th className="hide-sm">Hours</th><th className="hide-md">Location</th><th className="hide-md">Phone</th><th className="hide-sm">Flags</th><th /></tr></thead><tbody>
              {shown.map(({ p, state, row, flags, leave }) => (
                <tr key={p.id}><td><div className="who"><Avatar p={p} size={32} /><div><b>{p.full_name}</b><small>{p.dept || p.emp_code}</small></div></div></td>
                  <td><Chip tone={stateTone(state)}>{state === "absent" && date === today && !(flags) ? "Absent" : LABEL[state]}</Chip>{row?.source && row.source !== "app" && <Chip tone="info" dot={false}>{row.source === "manual" ? "Manual" : "Corrected"}</Chip>}</td>
                  <td>{fmtTime(row?.check_in)}</td><td>{fmtTime(row?.check_out)}</td><td className="hide-sm">{durLabel(workedHours(row))}</td>
                  <td className="hide-md">{row ? (row.in_dist_m != null ? <span className="ok"><Icon n="check" s={14} />{row.in_dist_m} m from office</span> : <span className="muted">Not recorded</span>) : "—"}</td>
                  <td className="hide-md">{row ? (row.device_id ? <span className="ok"><Icon n="check" s={14} />Registered phone</span> : <span className="muted">Manual entry</span>) : "—"}</td>
                  <td className="hide-sm">{flags?.late && <Chip tone="late" dot={false}>{flags.lateMin} min late</Chip>}{flags?.early && <Chip tone="warn" dot={false}>Left {flags.earlyMin} min early</Chip>}{flags?.missed && <Chip tone="bad" dot={false}>No check-out</Chip>}{flags?.short && !flags.missed && <Chip tone="mute" dot={false}>Under {office.min_hours} h</Chip>}</td>
                  <td className="act"><button className="btn sm" onClick={() => setCorr({ person: p, day: date, row })}>{row ? "Correct" : "Add"}</button></td></tr>))}
            </tbody></table></div>
            <Pager page={page} pages={pages} onPage={setPage} total={dayRows.length} size={pageSize} /></>)}

          {mode === "employee" && (empRows.length === 0 ? <Empty icon="user" title="Choose an employee" /> : <div className="table-wrap"><table className="tbl"><thead><tr><th>Date</th><th>Status</th><th>Check-in</th><th>Check-out</th><th>Hours</th><th className="hide-sm">Remarks</th><th /></tr></thead><tbody>
            {empRows.filter((r) => r.state !== "future").map((r) => <tr key={r.day} className={r.state === "off" || r.state === "holiday" ? "dim" : ""}><td>{fmtWd3(r.day)}, {fmtShort(r.day)}</td><td><Chip tone={r.state}>{LABEL[r.state]}{r.state === "holiday" ? ": " + hmap.get(r.day) : ""}</Chip></td><td>{fmtTime(r.row?.check_in)}</td><td>{fmtTime(r.row?.check_out)}</td><td>{durLabel(workedHours(r.row))}</td><td className="hide-sm">{r.row?.remarks || ""}</td><td className="act">{r.state !== "off" && r.state !== "holiday" && <button className="btn sm" onClick={() => setCorr({ person: byId.get(selEmp), day: r.day, row: r.row })}>{r.row ? "Correct" : "Add"}</button>}</td></tr>)}
          </tbody></table></div>)}

          {mode === "dept" && (deptRows.length === 0 ? <Empty icon="building" title="No departments yet" text="Set a department on each employee to compare teams." /> : <div className="table-wrap"><table className="tbl"><thead><tr><th>Department</th><th>People</th><th>Present</th><th>Late</th><th>Leave</th><th>Absent</th><th>Attendance</th></tr></thead><tbody>
            {deptRows.map((r) => <tr key={r.name}><td><b>{r.name}</b></td><td>{r.n}</td><td>{r.present}</td><td>{r.late}</td><td>{r.leave}</td><td>{r.absent}</td><td><div className="meter"><i style={{ width: (r.pct || 0) + "%" }} /><span>{r.pct == null ? "—" : r.pct + "%"}</span></div></td></tr>)}
          </tbody></table></div>)}

          {mode === "audit" && (d.data.audit.length === 0 ? <Empty icon="shield" title="No manual changes yet" text="Every correction an admin makes appears here, with the reason." /> : <div className="table-wrap"><table className="tbl"><thead><tr><th>When</th><th>Employee</th><th>Date</th><th>Changed by</th><th>Before</th><th>After</th><th>Reason</th></tr></thead><tbody>
            {d.data.audit.slice(0, 200).map((a) => { const t = (x) => (x ? `${fmtTime(x.check_in)} to ${fmtTime(x.check_out)}` : "No record"); return <tr key={a.id}><td>{fmtDateTime(a.created_at)}</td><td>{byId.get(a.user_id)?.full_name || "—"}</td><td>{fmtShort(a.day)}</td><td>{byId.get(a.admin_id)?.full_name || "—"}</td><td>{t(a.before)}</td><td>{t(a.after)}</td><td>{a.reason}</td></tr>; })}
          </tbody></table></div>)}
        </>}
      </Card>
      {corr && <Correct {...corr} profiles={profiles} onClose={() => setCorr(null)} onDone={d.reload} />}
    </div>
  );
}
