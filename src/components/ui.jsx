import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

const P = {
  home: "M3 10.5 12 3l9 7.5V21a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z",
  users: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
  user: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8",
  userPlus: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M19 8v6M22 11h-6",
  clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20M12 6v6l4 2",
  phone: "M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2M12 18h.01",
  pin: "M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0M12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6",
  cal: "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2",
  chart: "M3 3v18h18M7 15l4-4 3 3 5-6",
  shield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10",
  gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1",
  bell: "M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16M21 21l-4.3-4.3",
  plus: "M12 5v14M5 12h14",
  x: "M18 6 6 18M6 6l12 12",
  check: "M20 6 9 17l-5-5",
  chevR: "M9 18l6-6-6-6", chevL: "M15 18l-6-6 6-6", chevD: "M6 9l6 6 6-6",
  download: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3",
  upload: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12",
  edit: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z",
  trash: "M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6",
  key: "M21 2l-2 2m-7.6 7.6a5.5 5.5 0 1 1-7.8 7.8 5.5 5.5 0 0 1 7.8-7.8m0 0L15.5 7.5m0 0 3 3L22 7l-3-3m-3.5 3.5L19 4",
  lock: "M5 11h14a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1M8 11V7a4 4 0 0 1 8 0v4",
  logout: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9",
  sun: "M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10M12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4",
  moon: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8",
  alert: "M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0M12 9v4M12 17h.01",
  info: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20M12 16v-4M12 8h.01",
  file: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M16 13H8M16 17H8M10 9H8",
  sheet: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h8M12 11v8",
  print: "M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z",
  menu: "M3 6h18M3 12h18M3 18h18",
  megaphone: "M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13",
  trend: "M23 6l-9.5 9.5-5-5L1 18M17 6h6v6",
  activity: "M22 12h-4l-3 9L9 3l-3 9H2",
  sparkle: "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 16l.7 1.8L21.5 18.5l-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7z",
  login: "M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3",
  building: "M3 21h18M5 21V7l8-4v18M19 21V11l-6-4M9 9v.01M9 12v.01M9 15v.01M9 18v.01",
  camera: "M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8",
  refresh: "M23 4v6h-6M1 20v-6h6M3.5 9a9 9 0 0 1 14.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0 0 20.5 15",
  filter: "M22 3H2l8 9.5V19l4 2v-8.5z",
  eye: "M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6",
  copy: "M20 9h-9a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1",
  ban: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20M4.9 4.9l14.2 14.2",
  wifiOff: "M1 1l22 22M16.7 11.1A11 11 0 0 1 21 14M5 12.9a11 11 0 0 1 5.2-2.7M10.7 5.1A16 16 0 0 1 22.6 9M1.4 9a16 16 0 0 1 4.2-2.7M8.5 16.1a6 6 0 0 1 7 0M12 20h.01",
  star: "M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z",
  mail: "M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2M22 6l-10 7L2 6",
};
export const Icon = ({ n, s = 18, className = "", ...r }) => (
  <svg className={"ic " + className} width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...r}><path d={P[n] || P.info} /></svg>
);

export const initials = (n = "") => n.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
const HUES = [172, 215, 262, 28, 340, 195, 150, 305];
const hue = (s = "") => HUES[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length];

export function Avatar({ p, size = 36, ring }) {
  const name = p?.full_name || p?.name || "";
  const st = { width: size, height: size, fontSize: size * 0.38 };
  if (p?.photo_url) return <img className={"avatar" + (ring ? " ring" : "")} style={st} src={p.photo_url} alt={name} loading="lazy" />;
  return <span className={"avatar" + (ring ? " ring" : "")} style={{ ...st, "--h": hue(name) }} aria-label={name}>{initials(name)}</span>;
}

const TONE = { present: "good", late: "warn", leave: "info", absent: "bad", half: "warn", holiday: "mute", off: "mute", future: "mute", pending: "warn", approved: "good", rejected: "bad", cancelled: "mute", active: "good", inactive: "mute", info: "info", good: "good", warn: "warn", bad: "bad", mute: "mute" };
export const Chip = ({ tone, children, dot = true }) => <span className={"chip " + (TONE[tone] || tone || "mute")}>{dot && <i />}{children}</span>;

export function Sparkline({ data = [], w = 84, h = 28, color = "currentColor" }) {
  if (data.length < 2) return <svg width={w} height={h} aria-hidden="true" />;
  const max = Math.max(...data, 1), min = Math.min(...data, 0), r = max - min || 1;
  const pts = data.map((v, i) => [(i / (data.length - 1)) * (w - 2) + 1, h - 3 - ((v - min) / r) * (h - 6)]);
  const d = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
  return <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true"><path d={d + ` L${w - 1} ${h} L1 ${h} Z`} fill={color} opacity=".12" /><path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /><circle cx={pts.at(-1)[0]} cy={pts.at(-1)[1]} r="2.6" fill={color} /></svg>;
}

export function Stat({ icon, label, value, sub, tone = "teal", spark, onClick, delta }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag className={"stat t-" + tone + (onClick ? " click" : "")} onClick={onClick}>
      <div className="stat-top"><span className="stat-ic"><Icon n={icon} s={19} /></span>{spark && <span className="stat-spark"><Sparkline data={spark} /></span>}</div>
      <div className="stat-val">{value}</div>
      <div className="stat-lbl">{label}</div>
      {(sub || delta != null) && <div className="stat-sub">{sub}</div>}
    </Tag>
  );
}

export const Card = ({ title, action, children, className = "", pad = true, sub, icon }) => (
  <section className={"card " + className}>
    {(title || action) && <header className="card-h"><div className="card-t">{icon && <span className="card-ic"><Icon n={icon} s={17} /></span>}<div><h3>{title}</h3>{sub && <p>{sub}</p>}</div></div>{action && <div className="card-a">{action}</div>}</header>}
    <div className={pad ? "card-b" : "card-b flush"}>{children}</div>
  </section>
);

export const PageHead = ({ title, sub, actions }) => (
  <div className="page-h"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{actions && <div className="page-a">{actions}</div>}</div>
);

export const Empty = ({ icon = "info", title, text, action }) => (
  <div className="empty"><span><Icon n={icon} s={26} /></span><b>{title}</b>{text && <p>{text}</p>}{action}</div>
);

export const Spinner = ({ label = "Loading" }) => <div className="spin-wrap" role="status"><i className="spin" /><span>{label}…</span></div>;
export const ErrorBox = ({ error, retry }) => error ? <div className="alert bad" role="alert"><Icon n="alert" /><div><b>Something went wrong</b><p>{error}</p></div>{retry && <button className="btn sm" onClick={retry}>Try again</button>}</div> : null;

export function Field({ label, hint, error, children, className = "" }) {
  return <label className={"field " + className}><span className="field-l">{label}</span>{children}{hint && !error && <small>{hint}</small>}{error && <small className="err">{error}</small>}</label>;
}

export function Modal({ title, sub, onClose, children, foot, wide, drawer }) {
  const ref = useRef(), closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const k = (e) => e.key === "Escape" && closeRef.current?.();
    document.addEventListener("keydown", k);
    const prev = document.activeElement;
    if (!ref.current?.contains(document.activeElement)) ref.current?.focus();
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", k); document.body.style.overflow = ""; prev?.focus?.(); };
  }, []);
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={"modal" + (wide ? " wide" : "") + (drawer ? " drawer" : "")} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <header><div><h2>{title}</h2>{sub && <p>{sub}</p>}</div><button className="icon-btn" onClick={onClose} aria-label="Close"><Icon n="x" /></button></header>
        <div className="modal-b">{children}</div>
        {foot && <footer>{foot}</footer>}
      </div>
    </div>
  );
}

export function Confirm({ title, text, confirm = "Confirm", danger, onYes, onNo, busy, children, disabled }) {
  return <Modal title={title} onClose={onNo} foot={<><button className="btn" onClick={onNo}>Cancel</button><button className={"btn " + (danger ? "danger" : "primary")} disabled={busy || disabled} onClick={onYes}>{busy ? "Working…" : confirm}</button></>}><p className="muted">{text}</p>{children}</Modal>;
}

const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastHost({ children }) {
  const [list, setList] = useState([]);
  const push = useCallback((msg, tone = "good") => {
    const id = Math.random();
    setList((l) => [...l, { id, msg, tone }]);
    setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), 4200);
  }, []);
  return <ToastCtx.Provider value={push}>{children}<div className="toasts" aria-live="polite">{list.map((t) => <div key={t.id} className={"toast " + t.tone}><Icon n={t.tone === "bad" ? "alert" : "check"} s={16} />{t.msg}</div>)}</div></ToastCtx.Provider>;
}

export function Tabs({ tabs, value, onChange }) {
  return <div className="tabs" role="tablist">{tabs.map(([k, l, n]) => <button key={k} role="tab" aria-selected={value === k} className={value === k ? "on" : ""} onClick={() => onChange(k)}>{l}{n != null && n > 0 && <em>{n}</em>}</button>)}</div>;
}

export function Pager({ page, pages, onPage, total, size }) {
  if (pages <= 1) return total != null ? <div className="pager"><span>{total} {total === 1 ? "record" : "records"}</span></div> : null;
  return <div className="pager"><span>{page * size + 1}–{Math.min(total, (page + 1) * size)} of {total}</span><div><button className="icon-btn" disabled={page === 0} onClick={() => onPage(page - 1)} aria-label="Previous page"><Icon n="chevL" s={16} /></button><b>{page + 1} / {pages}</b><button className="icon-btn" disabled={page >= pages - 1} onClick={() => onPage(page + 1)} aria-label="Next page"><Icon n="chevR" s={16} /></button></div></div>;
}

export function Segmented({ options, value, onChange }) {
  return <div className="seg">{options.map(([k, l]) => <button key={k} className={value === k ? "on" : ""} onClick={() => onChange(k)}>{l}</button>)}</div>;
}

export function Switch({ on, onChange, label }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className={"switch" + (on ? " on" : "")} onClick={() => onChange(!on)}><i /></button>;
}

export function PinPad({ value, onChange, len = 6, disabled }) {
  const press = (d) => !disabled && value.length < len && onChange(value + d);
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"];
  return (
    <div className="pinpad">
      <div className="pin-dots" aria-label={`${value.length} of ${len} digits entered`}>{Array.from({ length: len }).map((_, i) => <i key={i} className={i < value.length ? "f" : ""} />)}</div>
      <div className="pin-keys">{keys.map((k, i) => k === "" ? <span key={i} /> : <button key={i} type="button" disabled={disabled} aria-label={k === "⌫" ? "Delete" : k} onClick={() => (k === "⌫" ? onChange(value.slice(0, -1)) : press(k))}>{k}</button>)}</div>
    </div>
  );
}

export function Strength({ pw }) {
  const s = [pw.length >= 10, /[a-z]/.test(pw) && /[A-Z]/.test(pw), /\d/.test(pw), /[^A-Za-z0-9]/.test(pw)];
  const n = s.filter(Boolean).length;
  return <div className="strength"><div>{[0, 1, 2, 3].map((i) => <i key={i} className={i < n ? "on n" + n : ""} />)}</div><small>{pw ? ["Too weak", "Weak", "Fair", "Good", "Strong"][n] : "Use 10+ characters with upper and lower case, a number and a symbol"}</small></div>;
}
export const strongEnough = (pw) => pw.length >= 10 && /[a-z]/.test(pw) && /[A-Z]/.test(pw) && /\d/.test(pw);

export const useDebounced = (v, ms = 250) => { const [d, setD] = useState(v); useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]); return d; };

export const copyText = async (t) => { try { await navigator.clipboard.writeText(t); return true; } catch { return false; } };
