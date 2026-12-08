import { useMemo, useRef, useState } from "react";
import { supabase } from "../../supabase.js";
import { fetchAll, q, useApp, useLoad } from "../../lib/hooks.js";
import { fmtDate, fmtShort, fmtWd3, fmtWeekday, fmtMonth, todayStr } from "../../lib/dates.js";
import { leaveDays, leaveName } from "../../lib/rules.js";
import { holidayTemplateCsv, parseHolidayFile } from "../../lib/export.js";
import { Avatar, Card, Chip, Confirm, Empty, ErrorBox, Field, Icon, Modal, PageHead, Spinner, Tabs, useToast } from "../../components/ui.jsx";

function ImportHolidays({ onClose, onDone, existing }) {
  const toast = useToast(); const ref = useRef();
  const [res, setRes] = useState(null), [busy, setBusy] = useState(false), [name, setName] = useState("");
  const pick = async (file) => { if (!file) return; setName(file.name); setRes(await parseHolidayFile(file)); };
  const good = res?.rows.filter((r) => !r.error) || [], bad = res?.rows.filter((r) => r.error) || [];
  const save = async () => {
    setBusy(true);
    const { error } = await supabase.from("holidays").upsert(good.map((r) => ({ day: r.day, name: r.name })), { onConflict: "day" });
    setBusy(false); if (error) return toast(error.message, "bad");
    toast(`${good.length} holiday${good.length === 1 ? "" : "s"} saved`); onDone(); onClose();
  };
  return (
    <Modal wide title="Import holidays" sub="Upload a CSV or Excel (.xlsx) file with a Date column and a Holiday name column." onClose={onClose}
      foot={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy || good.length === 0} onClick={save}>{busy ? "Saving…" : good.length ? `Import ${good.length} holiday${good.length === 1 ? "" : "s"}` : "Import"}</button></>}>
      <div className={"drop" + (res ? " has" : "")} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files?.[0]); }}>
        <Icon n="upload" s={26} /><b>{name || "Drop a file here"}</b><span>{name ? "Choose another file to replace it" : "or choose one from your computer"}</span>
        <div className="btn-row center"><button className="btn" onClick={() => ref.current.click()}>Choose file</button><button className="btn" onClick={holidayTemplateCsv}><Icon n="download" s={16} />Download template</button></div>
        <input ref={ref} type="file" accept=".csv,.xlsx,text/csv" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
      <p className="muted sm">Dates can be written as 2027-01-26, 26/01/2027 or 26 Jan 2027. A date that already exists is updated with the new name.</p>
      {res?.error && <div className="alert bad" role="alert"><Icon n="alert" /><p>{res.error}</p></div>}
      {res && !res.error && <>
        <div className="btn-row"><Chip tone="good">{good.length} ready</Chip>{bad.length > 0 && <Chip tone="bad">{bad.length} need fixing</Chip>}{good.filter((r) => existing.has(r.day)).length > 0 && <Chip tone="warn">{good.filter((r) => existing.has(r.day)).length} will update existing</Chip>}</div>
        <div className="table-wrap prev"><table className="tbl compact"><thead><tr><th>Row</th><th>Date</th><th>Holiday</th><th>Check</th></tr></thead><tbody>{res.rows.map((r) => <tr key={r.line} className={r.error ? "bad-row" : ""}><td>{r.line}</td><td>{r.day ? fmtDate(r.day) : "—"}</td><td>{r.name || "—"}</td><td>{r.error ? <span className="err">{r.error}</span> : existing.has(r.day) ? <span className="muted">Updates existing</span> : <span className="ok"><Icon n="check" s={14} />New</span>}</td></tr>)}</tbody></table></div>
        {bad.length > 0 && <p className="muted sm">Rows with a problem are skipped. Fix them in the file and import again, or add them one by one.</p>}
      </>}
    </Modal>
  );
}

function AddHoliday({ onClose, onDone }) {
  const toast = useToast(); const [day, setDay] = useState(""), [name, setName] = useState(""), [busy, setBusy] = useState(false);
  const save = async (e) => { e.preventDefault(); setBusy(true); const { error } = await supabase.from("holidays").upsert({ day, name: name.trim() }, { onConflict: "day" }); setBusy(false); if (error) return toast(error.message, "bad"); toast("Holiday saved"); onDone(); onClose(); };
  return <Modal title="Add holiday" onClose={onClose} foot={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" form="hol" disabled={busy || !day || name.trim().length < 2}>Save holiday</button></>}>
    <form id="hol" onSubmit={save} className="stack"><Field label="Date"><input type="date" value={day} onChange={(e) => setDay(e.target.value)} required autoFocus /></Field><Field label="Holiday name"><input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required /></Field></form></Modal>;
}

export default function LeaveHolidays() {
  const { profiles, office, hmap, holidays, reloadCore } = useApp(); const toast = useToast();
  const [tab, setTab] = useState("pending"), [year, setYear] = useState(new Date().getFullYear()), [modal, setModal] = useState(null), [del, setDel] = useState(null), [note, setNote] = useState({}), [busy, setBusy] = useState(false);
  const byId = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);
  const d = useLoad(() => fetchAll((a, b) => supabase.from("leaves").select("*").order("from_date", { ascending: false }).range(a, b)), []);
  const decide = async (l, status) => {
    setBusy(true); const { error } = await supabase.from("leaves").update({ status, admin_note: (note[l.id] || "").trim() || null }).eq("id", l.id); setBusy(false);
    if (error) return toast(error.message, "bad"); toast(`Leave ${status}`); d.reload();
  };
  const removeHoliday = async () => { setBusy(true); const { error } = await supabase.from("holidays").delete().eq("day", del.day); setBusy(false); if (error) return toast(error.message, "bad"); toast("Holiday removed"); setDel(null); reloadCore(); };
  const leaves = d.data || [], pending = leaves.filter((l) => l.status === "pending"), hist = leaves.filter((l) => l.status !== "pending");
  const yh = holidays.filter((h) => h.day.startsWith(String(year)));
  const months = [...new Set(yh.map((h) => h.day.slice(0, 7)))];
  const nm = (id) => byId.get(id)?.full_name || "Unknown";
  const row = (l, actions) => <li key={l.id}><Avatar p={byId.get(l.user_id)} size={40} /><div className="grow"><b>{nm(l.user_id)}</b><small>{leaveName(office, l.type)} · {fmtShort(l.from_date)}{l.to_date !== l.from_date ? " to " + fmtShort(l.to_date) : ""} · {leaveDays(l, office, hmap)} working day{leaveDays(l, office, hmap) === 1 ? "" : "s"}</small>{l.reason && <p>{l.reason}</p>}{l.admin_note && !actions && <p className="muted">Note: {l.admin_note}</p>}</div>{actions || <span className="row-r"><Chip tone={l.status}>{l.status}</Chip>{l.decided_by && <small>by {nm(l.decided_by)}</small>}</span>}</li>;
  return (
    <div className="page">
      <PageHead title="Leave and holidays" sub="Approve time off and keep the holiday calendar up to date" actions={tab === "holidays" ? <><button className="btn" onClick={() => setModal("add")}><Icon n="plus" s={16} />Add holiday</button><button className="btn primary" onClick={() => setModal("import")}><Icon n="upload" s={16} />Import CSV or Excel</button></> : null} />
      <Tabs value={tab} onChange={setTab} tabs={[["pending", "Requests", pending.length], ["history", "History"], ["holidays", "Holidays"]]} />
      {d.error && <ErrorBox error={d.error} retry={d.reload} />}
      {tab !== "holidays" && (d.loading && !d.data ? <Spinner /> :
        <Card pad={false}>
          {tab === "pending" && (pending.length === 0 ? <Empty icon="check" title="No requests waiting" text="New leave requests will show up here." /> : <ul className="rows">{pending.map((l) => row(l, <div className="decide"><input placeholder="Note to employee (optional)" value={note[l.id] || ""} onChange={(e) => setNote({ ...note, [l.id]: e.target.value })} maxLength={150} aria-label="Note" /><span className="row-a"><button className="btn good" disabled={busy} onClick={() => decide(l, "approved")}>Approve</button><button className="btn" disabled={busy} onClick={() => decide(l, "rejected")}>Reject</button></span></div>))}</ul>)}
          {tab === "history" && (hist.length === 0 ? <Empty icon="file" title="No past requests" /> : <ul className="rows">{hist.slice(0, 150).map((l) => row(l))}</ul>)}
        </Card>)}
      {tab === "holidays" && (
        <Card pad={false} title={`Holidays ${year}`} sub={`${yh.length} on the calendar`} action={<div className="year"><button className="icon-btn" onClick={() => setYear(year - 1)} aria-label="Previous year"><Icon n="chevL" s={16} /></button><b>{year}</b><button className="icon-btn" onClick={() => setYear(year + 1)} aria-label="Next year"><Icon n="chevR" s={16} /></button></div>}>
          {yh.length === 0 ? <Empty icon="cal" title={`No holidays for ${year}`} text="Add them one by one, or import a whole list from a CSV or Excel file." action={<button className="btn primary" onClick={() => setModal("import")}>Import CSV or Excel</button>} /> :
            months.map((m) => <div key={m} className="hol-month"><h4>{fmtMonth(m + "-01")}</h4><ul className="rows">{yh.filter((h) => h.day.startsWith(m)).map((h) => <li key={h.day}><div className="date-tile"><b>{h.day.slice(8)}</b><span>{fmtWd3(h.day)}</span></div><div className="grow"><b>{h.name}</b><small>{fmtWeekday(h.day)}{h.day < todayStr() ? " · past" : ""}</small></div><button className="icon-btn" onClick={() => setDel(h)} aria-label={`Remove ${h.name}`}><Icon n="trash" s={17} /></button></li>)}</ul></div>)}
        </Card>)}
      {modal === "import" && <ImportHolidays existing={hmap} onClose={() => setModal(null)} onDone={reloadCore} />}
      {modal === "add" && <AddHoliday onClose={() => setModal(null)} onDone={reloadCore} />}
      {del && <Confirm title="Remove holiday?" danger confirm="Remove" busy={busy} text={`${del.name} (${fmtDate(del.day)}) will become a normal working day.`} onNo={() => setDel(null)} onYes={removeHoliday} />}
    </div>
  );
}
