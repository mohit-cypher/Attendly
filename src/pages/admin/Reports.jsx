import { useMemo, useState } from "react";
import { supabase } from "../../supabase.js";
import { fetchAll, useApp, useLoad } from "../../lib/hooks.js";
import { addDays, fmtDate, monthEnd, monthStart, addMonths, todayStr } from "../../lib/dates.js";
import { loadAttendance, loadLeaves, makeCtx } from "../../lib/data.js";
import { REPORTS, buildReport, reportTitle } from "../../lib/reports.js";
import { exportCsv, exportPdf, exportXlsx, printTable } from "../../lib/export.js";
import { Card, Empty, ErrorBox, Icon, PageHead, Spinner, useToast } from "../../components/ui.jsx";

export default function Reports() {
  const { profiles, office, hmap } = useApp(); const toast = useToast();
  const today = todayStr();
  const [kind, setKind] = useState("monthly"), [preset, setPreset] = useState("month"), [from, setFrom] = useState(monthStart(today)), [to, setTo] = useState(today), [dept, setDept] = useState("all"), [emp, setEmp] = useState("all"), [busy, setBusy] = useState(false);
  const depts = [...new Set(profiles.map((p) => p.dept).filter(Boolean))].sort();
  const emps = profiles.filter((p) => p.role === "employee").sort((a, b) => a.full_name.localeCompare(b.full_name));
  const choose = (p) => {
    setPreset(p);
    if (p === "today") { setFrom(today); setTo(today); }
    if (p === "week") { setFrom(addDays(today, -6)); setTo(today); }
    if (p === "month") { setFrom(monthStart(today)); setTo(today); }
    if (p === "last") { const l = addMonths(today, -1); setFrom(monthStart(l)); setTo(monthEnd(l)); }
    if (p === "year") { setFrom(today.slice(0, 4) + "-01-01"); setTo(today); }
  };
  const single = kind === "daily"; const f = single ? to : from;
  const d = useLoad(async () => {
    const needs = { audit: kind === "corrections", act: kind === "security", req: kind === "device" };
    const [attRows, leaves, audit, activity, requests] = await Promise.all([
      loadAttendance(f, to), loadLeaves(f, to),
      needs.audit ? fetchAll((a, b) => supabase.from("attendance_audit").select("*").gte("day", f).lte("day", to).range(a, b)) : [],
      needs.act ? fetchAll((a, b) => supabase.from("activity_log").select("*").in("severity", ["warning", "alert"]).gte("created_at", f + "T00:00:00+05:30").lte("created_at", to + "T23:59:59+05:30").order("created_at", { ascending: false }).range(a, b)) : [],
      needs.req ? fetchAll((a, b) => supabase.from("device_requests").select("*").order("created_at", { ascending: false }).range(a, b)) : [],
    ]);
    return { attRows, leaves, audit, activity, requests };
  }, [kind, f, to]);

  const rep = useMemo(() => {
    if (!d.data) return null;
    const c = { ...makeCtx({ attRows: d.data.attRows, leaves: d.data.leaves, office, hmap }), profiles, audit: d.data.audit, activity: d.data.activity, requests: d.data.requests };
    return buildReport(kind, c, { from: f, to, dept, emp: kind === "employee" && emp === "all" ? emps[0]?.id : emp });
  }, [d.data, kind, f, to, dept, emp, profiles, office, hmap]); // eslint-disable-line
  const title = reportTitle(kind), sub = `${single ? fmtDate(to) : fmtDate(f) + " to " + fmtDate(to)}${dept !== "all" ? " · " + dept : ""} · ${office.name || "Attendly"}`;
  const file = `${kind}-report-${f}${single ? "" : "-to-" + to}`;
  const run = async (fn) => { setBusy(true); try { await fn(); } catch { toast("The file could not be created. Try another format.", "bad"); } setBusy(false); };

  return (
    <div className="page">
      <PageHead title="Reports" sub="Pick a report, choose the period, then download or print it" />
      <div className="rep-grid">{REPORTS.map(([k, l, s, ic]) => <button key={k} className={"rep" + (kind === k ? " on" : "")} onClick={() => setKind(k)} aria-pressed={kind === k}><span><Icon n={ic} s={19} /></span><b>{l}</b><small>{s}</small></button>)}</div>
      <Card title={title} sub={sub} pad={false} action={rep && rep.rows.length > 0 && <div className="btn-row"><button className="btn sm" disabled={busy} onClick={() => run(() => exportXlsx(file, rep.columns, rep.rows, title.slice(0, 30)))}><Icon n="sheet" s={15} />Excel</button><button className="btn sm" disabled={busy} onClick={() => exportCsv(file, rep.columns, rep.rows)}><Icon n="download" s={15} />CSV</button><button className="btn sm" disabled={busy} onClick={() => run(() => exportPdf(file, title, sub, rep.columns, rep.rows))}><Icon n="file" s={15} />PDF</button><button className="btn sm" onClick={() => !printTable(title, sub, rep.columns, rep.rows) && toast("Allow pop-ups to print.", "bad")}><Icon n="print" s={15} />Print</button></div>}>
        <div className="toolbar">
          {!single && <select value={preset} onChange={(e) => choose(e.target.value)} aria-label="Period"><option value="today">Today</option><option value="week">Last 7 days</option><option value="month">This month</option><option value="last">Last month</option><option value="year">This year</option><option value="custom">Custom range</option></select>}
          {single ? <label className="inl">Date<input type="date" value={to} max={today} onChange={(e) => { setTo(e.target.value); setFrom(e.target.value); }} /></label> : <><label className="inl">From<input type="date" value={from} max={to} onChange={(e) => { setFrom(e.target.value); setPreset("custom"); }} /></label><label className="inl">To<input type="date" value={to} min={from} max={today} onChange={(e) => { setTo(e.target.value); setPreset("custom"); }} /></label></>}
          {kind === "employee" ? <select value={emp === "all" ? emps[0]?.id : emp} onChange={(e) => setEmp(e.target.value)} aria-label="Employee">{emps.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}</select> : <select value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Department"><option value="all">All departments</option>{depts.map((x) => <option key={x}>{x}</option>)}</select>}
        </div>
        {d.loading && !d.data ? <Spinner label="Preparing report" /> : d.error ? <ErrorBox error={d.error} retry={d.reload} /> : !rep || rep.rows.length === 0 ? <Empty icon="file" title="Nothing to report" text={rep?.note || "No records match this period and filter."} /> :
          <><div className="table-wrap prev tall"><table className="tbl compact"><thead><tr>{rep.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead><tbody>{rep.rows.slice(0, 200).map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c === "" || c == null ? "—" : c}</td>)}</tr>)}</tbody></table></div>
            <div className="pager"><span>{rep.rows.length} row{rep.rows.length === 1 ? "" : "s"}{rep.rows.length > 200 ? " · preview shows the first 200, downloads include all" : ""}</span></div></>}
      </Card>
    </div>
  );
}
