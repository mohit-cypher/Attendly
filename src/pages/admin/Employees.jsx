import { useMemo, useRef, useState } from "react";
import { supabase } from "../../supabase.js";
import { callFn, q, useApp, useLoad } from "../../lib/hooks.js";
import { addDays, durLabel, fmtDate, fmtDateTime, fmtShort, fmtTime, fmtWd3, todayStr, eachDay } from "../../lib/dates.js";
import { dayState, leaveBalance, summarize, workedHours, leaveName } from "../../lib/rules.js";
import { DEVICE_COLS, loadAttendance, loadLeaves, makeCtx } from "../../lib/data.js";
import { uploadAvatar } from "../../lib/image.js";
import { loginName, realEmail } from "../../lib/labels.js";
import { Avatar, Card, Chip, Confirm, Empty, ErrorBox, Field, Icon, Modal, PageHead, Pager, Spinner, Tabs, useDebounced, useToast } from "../../components/ui.jsx";
import { CredentialsModal, EmployeeForm } from "./EmployeeForm.jsx";

const SIZE = 10;
const ROLE = { super_admin: "Super admin", hr_admin: "HR admin", employee: "Employee" };

function Drawer({ person, onClose, onChanged }) {
  const { office, hmap, isSuper, me, reloadCore } = useApp(); const toast = useToast();
  const [tab, setTab] = useState("overview"), [modal, setModal] = useState(null), [busy, setBusy] = useState(false), [confirmCode, setConfirmCode] = useState("");
  const fileRef = useRef();
  const today = todayStr(), from = addDays(today, -29);
  const d = useLoad(async () => {
    const [att, leaves, devices, reqs] = await Promise.all([loadAttendance(from, today, person.id), loadLeaves(addDays(today, -365), addDays(today, 60), person.id),
      q(supabase.from("devices").select(DEVICE_COLS).eq("user_id", person.id).order("registered_at", { ascending: false })), q(supabase.from("device_requests").select("*").eq("user_id", person.id).order("created_at", { ascending: false }))]);
    return { att, leaves, devices, reqs };
  }, [person.id]);
  const ctx = d.data ? makeCtx({ attRows: d.data.att, leaves: d.data.leaves, office, hmap }) : null;
  const sum = ctx ? summarize(person.id, from, today, ctx) : null;
  const self = person.id === me.id;
  const canEdit = isSuper || person.role === "employee";

  const act = async (body, done) => {
    setBusy(true); const r = await callFn("admin-actions", { id: person.id, ...body }); setBusy(false);
    if (!r?.ok) { toast(r?.error || "That did not work. Try again.", "bad"); return; }
    await reloadCore(); onChanged(); done?.(r);
  };
  const photo = async (e) => {
    const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
    try { const url = await uploadAvatar(person.id, f); const { error } = await supabase.from("profiles").update({ photo_url: url }).eq("id", person.id); if (error) throw error; await reloadCore(); onChanged(); toast("Photo updated"); } catch (x) { toast(x.message, "bad"); }
  };
  const activeDev = d.data?.devices.find((x) => x.status === "active");

  return (
    <Modal drawer wide title={person.full_name} sub={`${person.emp_code} · ${ROLE[person.role]}`} onClose={onClose}>
      <div className="dr-head">
        <div className="dr-photo"><Avatar p={person} size={72} ring />{canEdit && <><button className="icon-btn cam" onClick={() => fileRef.current.click()} aria-label="Change photo"><Icon n="camera" s={15} /></button><input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={photo} /></>}</div>
        <div className="dr-meta"><Chip tone={person.active ? "active" : "inactive"}>{person.active ? "Active" : "Inactive"}</Chip><p>{person.title || "No job title"}{person.dept ? " · " + person.dept : ""}</p><p className="muted">{realEmail(person.email) || "Signs in with " + person.emp_code}{person.mobile ? " · " + person.mobile : ""}</p></div>
      </div>
      {canEdit && <div className="btn-row">
        <button className="btn sm" onClick={() => setModal("edit")}><Icon n="edit" s={15} />Edit</button>
        <button className="btn sm" disabled={busy} onClick={() => setModal("pin")}><Icon n="key" s={15} />Reset PIN</button>
        <button className="btn sm" disabled={busy} onClick={() => setModal("pw")}><Icon n="lock" s={15} />Reset password</button>
        {!self && <button className="btn sm" onClick={() => setModal(person.active ? "deactivate" : "activate")}><Icon n="ban" s={15} />{person.active ? "Deactivate" : "Activate"}</button>}
        {isSuper && !self && <button className="btn sm danger-o" onClick={() => { setConfirmCode(""); setModal("remove"); }}><Icon n="trash" s={15} />Remove</button>}
      </div>}
      <Tabs value={tab} onChange={setTab} tabs={[["overview", "Overview"], ["attendance", "Attendance"], ["device", "Device"], ["leave", "Leave"]]} />
      {d.loading && !d.data ? <Spinner /> : d.error ? <ErrorBox error={d.error} retry={d.reload} /> : (
        <div className="dr-body">
          {tab === "overview" && sum && <>
            <div className="mini-stats"><div><b>{sum.pct == null ? "–" : sum.pct + "%"}</b><span>Attendance, 30 days</span></div><div><b>{sum.present}</b><span>Days present</span></div><div><b>{sum.late}</b><span>Late</span></div><div><b>{sum.absent}</b><span>Absent</span></div><div><b>{sum.leave}</b><span>On leave</span></div><div><b>{durLabel(sum.worked ? sum.hours / sum.worked : null)}</b><span>Avg per day</span></div></div>
            <dl className="kv"><div><dt>Joined</dt><dd>{fmtDate(person.joined)}</dd></div><div><dt>Phone</dt><dd>{activeDev ? <>Registered · {activeDev.label || "phone"}</> : "None registered"}</dd></div><div><dt>Last used</dt><dd>{activeDev?.last_seen ? fmtDateTime(activeDev.last_seen) : "—"}</dd></div></dl>
          </>}
          {tab === "attendance" && ctx && (
            <div className="table-wrap"><table className="tbl compact"><thead><tr><th>Date</th><th>Status</th><th>In</th><th>Out</th><th>Hours</th></tr></thead><tbody>
              {eachDay(from, today).reverse().map((day) => { const s = dayState(person.id, day, ctx); if (s.state === "off" || s.state === "future") return null; return <tr key={day}><td>{fmtWd3(day)}, {fmtShort(day)}</td><td><Chip tone={s.state}>{{ present: "Present", late: "Late", half: "Half day", leave: "Leave", absent: "Absent", holiday: "Holiday" }[s.state]}</Chip></td><td>{fmtTime(s.row?.check_in)}</td><td>{fmtTime(s.row?.check_out)}</td><td>{durLabel(workedHours(s.row))}</td></tr>; })}
            </tbody></table></div>)}
          {tab === "device" && <>
            <h4 className="sub-h">Current phone</h4>
            {activeDev ? <div className="item"><Icon n="phone" /><div><b>{activeDev.label || "Phone"}</b><small>Registered {fmtDateTime(activeDev.registered_at)} · last used {activeDev.last_seen ? fmtDateTime(activeDev.last_seen) : "never"}</small></div><Chip tone="good">Active</Chip></div> : <Empty icon="phone" title="No phone registered" text="The employee registers their phone from the Check in page." />}
            <h4 className="sub-h">History</h4>
            {d.data.devices.filter((x) => x.status !== "active").length === 0 && d.data.reqs.length === 0 ? <p className="muted">No earlier phones or change requests.</p> : <ul className="plain">
              {d.data.devices.filter((x) => x.status !== "active").map((x) => <li key={x.id}><b>{x.label || "Phone"}</b> revoked {fmtDateTime(x.revoked_at)}{x.revoke_reason ? ` · ${x.revoke_reason}` : ""}</li>)}
              {d.data.reqs.map((r) => <li key={r.id}>Change request {fmtDateTime(r.created_at)}: <Chip tone={r.status}>{r.status}</Chip> {r.reason ? `· ${r.reason}` : ""}</li>)}</ul>}
          </>}
          {tab === "leave" && <>
            <div className="bal">{leaveBalance(d.data.leaves, person.id, office, hmap, new Date().getFullYear()).map((b) => <div key={b.key}><b>{b.days > 0 ? `${b.left}` : b.used}</b><span>{b.name}{b.days > 0 ? ` left of ${b.days}` : " taken"}</span></div>)}</div>
            {d.data.leaves.length === 0 ? <Empty icon="cal" title="No leave on record" /> : <ul className="plain">{d.data.leaves.map((l) => <li key={l.id}>{leaveName(office, l.type)} · {fmtShort(l.from_date)}{l.to_date !== l.from_date ? " to " + fmtShort(l.to_date) : ""} <Chip tone={l.status}>{l.status}</Chip></li>)}</ul>}
          </>}
        </div>)}

      {modal === "edit" && <EmployeeForm person={person} onClose={() => setModal(null)} onSaved={onChanged} />}
      {modal === "pin" && <Confirm title="Reset PIN?" text={`A new 6-digit PIN is created for ${person.full_name}. The old one stops working immediately.`} confirm="Reset PIN" busy={busy} onNo={() => setModal(null)} onYes={() => act({ action: "reset_pin" }, (r) => setModal({ creds: { emp_code: person.emp_code, pin: r.pin } }))} />}
      {modal === "pw" && <Confirm title="Reset password?" text={`${person.full_name} will get a temporary password and must choose a new one at next sign-in.`} confirm="Reset password" busy={busy} onNo={() => setModal(null)} onYes={() => act({ action: "reset_password" }, (r) => setModal({ creds: { emp_code: person.emp_code, email: realEmail(person.email) || null, login_id: person.emp_code, temp_password: r.temp_password } }))} />}
      {modal?.creds && <CredentialsModal data={modal.creds} title="New credentials" onClose={() => setModal(null)} />}
      {(modal === "deactivate" || modal === "activate") && <Confirm title={modal === "deactivate" ? "Deactivate employee?" : "Activate employee?"} danger={modal === "deactivate"} confirm={modal === "deactivate" ? "Deactivate" : "Activate"} busy={busy} text={modal === "deactivate" ? `${person.full_name} will not be able to sign in or check in. Their records are kept.` : `${person.full_name} will be able to sign in and check in again.`} onNo={() => setModal(null)} onYes={() => act({ action: "update_employee", active: modal === "activate" }, () => { toast(modal === "activate" ? "Employee activated" : "Employee deactivated"); setModal(null); })} />}
      {modal === "remove" && <Confirm title="Remove permanently?" danger confirm="Remove forever" busy={busy} disabled={confirmCode !== person.emp_code} text={`This deletes ${person.full_name}'s login, attendance, leave and device records. This cannot be undone. Deactivating keeps the records instead.`} onNo={() => setModal(null)} onYes={() => act({ action: "delete_employee", confirm_code: confirmCode }, () => { toast("Employee removed"); onClose(); })}><Field label={`Type ${person.emp_code} to confirm`}><input value={confirmCode} onChange={(e) => setConfirmCode(e.target.value)} autoFocus /></Field></Confirm>}
    </Modal>
  );
}

export default function Employees() {
  const { profiles, office, hmap, reloadCore } = useApp();
  const [search, setSearch] = useState(""), [dept, setDept] = useState("all"), [status, setStatus] = useState("active"), [role, setRole] = useState("all"), [sort, setSort] = useState("name"), [page, setPage] = useState(0);
  const [add, setAdd] = useState(false), [sel, setSel] = useState(null);
  const s = useDebounced(search, 200);
  const today = todayStr();
  const meta = useLoad(async () => {
    const [att, devs] = await Promise.all([loadAttendance(today, today), q(supabase.from("devices").select(DEVICE_COLS).eq("status", "active"))]);
    return { att, devs };
  }, [today]);
  const depts = [...new Set(profiles.map((p) => p.dept).filter(Boolean))].sort();
  const list = useMemo(() => {
    let l = profiles.filter((p) => (status === "all" || (status === "active") === !!p.active) && (dept === "all" || p.dept === dept) && (role === "all" || (role === "admin" ? p.role !== "employee" : p.role === "employee")) && (!s || [p.full_name, p.email, p.emp_code, p.mobile, p.dept].some((x) => (x || "").toLowerCase().includes(s.toLowerCase()))));
    l = [...l].sort((a, b) => sort === "code" ? (a.emp_code || "").localeCompare(b.emp_code || "") : sort === "joined" ? (b.joined || "").localeCompare(a.joined || "") : a.full_name.localeCompare(b.full_name));
    return l;
  }, [profiles, s, dept, status, role, sort]);
  const pages = Math.ceil(list.length / SIZE), shown = list.slice(page * SIZE, page * SIZE + SIZE);
  const devOf = new Map((meta.data?.devs || []).map((x) => [x.user_id, x]));
  const attOf = new Map((meta.data?.att || []).map((x) => [x.user_id, x]));
  const live = sel && profiles.find((p) => p.id === sel);

  return (
    <div className="page">
      <PageHead title="Employees" sub={`${profiles.filter((p) => p.active).length} active · ${profiles.length} in total`} actions={<button className="btn primary" onClick={() => setAdd(true)}><Icon n="userPlus" s={17} />Add employee</button>} />
      <Card pad={false}>
        <div className="toolbar">
          <div className="search"><Icon n="search" s={17} /><input value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} placeholder="Search name, ID, email or phone" aria-label="Search employees" /></div>
          <select value={dept} onChange={(e) => { setDept(e.target.value); setPage(0); }} aria-label="Department"><option value="all">All departments</option>{depts.map((x) => <option key={x}>{x}</option>)}</select>
          <select value={role} onChange={(e) => { setRole(e.target.value); setPage(0); }} aria-label="Role"><option value="all">All roles</option><option value="employee">Employees</option><option value="admin">Admins</option></select>
          <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }} aria-label="Status"><option value="active">Active</option><option value="inactive">Inactive</option><option value="all">All</option></select>
          <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort by"><option value="name">Sort: name</option><option value="code">Sort: ID</option><option value="joined">Sort: newest</option></select>
        </div>
        {shown.length === 0 ? <Empty icon="users" title={profiles.length <= 1 ? "Add your first employee" : "No one matches"} text={profiles.length <= 1 ? "Employees get a login and a PIN as soon as you add them." : "Try clearing a filter or the search box."} action={profiles.length <= 1 && <button className="btn primary" onClick={() => setAdd(true)}>Add employee</button>} /> : (
          <div className="table-wrap"><table className="tbl rows-click"><thead><tr><th>Employee</th><th className="hide-sm">ID</th><th className="hide-md">Department</th><th>Today</th><th className="hide-sm">Phone</th><th>Status</th><th /></tr></thead><tbody>
            {shown.map((p) => { const a = attOf.get(p.id); const dv = devOf.get(p.id); return (
              <tr key={p.id} onClick={() => setSel(p.id)} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && setSel(p.id)}>
                <td><div className="who"><Avatar p={p} size={36} /><div><b>{p.full_name}</b><small>{realEmail(p.email) || "ID sign-in"}</small></div></div></td>
                <td className="hide-sm mono">{p.emp_code}</td><td className="hide-md">{p.dept || "—"}{p.role !== "employee" && <Chip tone="info" dot={false}>{ROLE[p.role]}</Chip>}</td>
                <td>{p.role !== "employee" ? "—" : a ? <Chip tone={a.status === "late" ? "late" : "present"}>{a.check_out ? "Out " + fmtTime(a.check_out) : "In " + fmtTime(a.check_in)}</Chip> : <span className="muted">Not in</span>}</td>
                <td className="hide-sm">{dv ? <Chip tone="good">Registered</Chip> : <Chip tone="mute">None</Chip>}</td>
                <td><Chip tone={p.active ? "active" : "inactive"}>{p.active ? "Active" : "Inactive"}</Chip></td>
                <td className="chev"><Icon n="chevR" s={16} /></td></tr>); })}
          </tbody></table></div>)}
        <Pager page={page} pages={pages} onPage={setPage} total={list.length} size={SIZE} />
      </Card>
      {add && <EmployeeForm onClose={() => setAdd(false)} />}
      {live && <Drawer key={live.id} person={live} onClose={() => setSel(null)} onChanged={() => { reloadCore(); meta.reload(); }} />}
    </div>
  );
}
