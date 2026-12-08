import { useState } from "react";

export const SERIES = { present: "var(--c-present)", late: "var(--c-late)", leave: "var(--c-leave)", absent: "var(--c-absent)" };
export const SERIES_NAME = { present: "Present", late: "Late", leave: "On leave", absent: "Absent" };

export function Legend({ items }) {
  return <ul className="legend">{items.map(([k, l, v]) => <li key={k}><i style={{ background: SERIES[k] || k }} />{l}{v != null && <b>{v}</b>}</li>)}</ul>;
}

// Donut with centre value
export function Donut({ parts, center, sub, size = 168 }) {
  const total = parts.reduce((a, p) => a + p.v, 0);
  const r = 62, c = 2 * Math.PI * r; let off = 0;
  const [hov, setHov] = useState(null);
  return (
    <div className="donut" style={{ width: size, height: size }}>
      <svg viewBox="0 0 160 160" role="img" aria-label={parts.map((p) => `${p.l} ${p.v}`).join(", ")}>
        <circle cx="80" cy="80" r={r} fill="none" stroke="var(--track)" strokeWidth="16" />
        {total > 0 && parts.filter((p) => p.v > 0).map((p) => {
          const len = (p.v / total) * c, gap = parts.filter((x) => x.v > 0).length > 1 ? 3 : 0;
          const el = <circle key={p.k} cx="80" cy="80" r={r} fill="none" stroke={SERIES[p.k] || p.k} strokeWidth={hov === p.k ? 19 : 16} strokeDasharray={`${Math.max(0, len - gap)} ${c}`} strokeDashoffset={-off} transform="rotate(-90 80 80)" strokeLinecap="butt" onMouseEnter={() => setHov(p.k)} onMouseLeave={() => setHov(null)}><title>{p.l}: {p.v}</title></circle>;
          off += len; return el;
        })}
      </svg>
      <div className="donut-c"><b>{hov ? parts.find((p) => p.k === hov).v : center}</b><span>{hov ? parts.find((p) => p.k === hov).l : sub}</span></div>
    </div>
  );
}

// Stacked bar chart; rows: [{label, present, late, leave, absent}]
export function StackBars({ rows, h = 190, keys = ["present", "late", "leave", "absent"] }) {
  const [hov, setHov] = useState(null);
  const W = 520, padL = 28, padB = 24, padT = 10, plotH = h - padB - padT;
  const max = Math.max(1, ...rows.map((r) => keys.reduce((a, k) => a + (r[k] || 0), 0)));
  const step = Math.ceil(max / 4), top = step * 4;
  const bw = Math.min(34, ((W - padL) / Math.max(rows.length, 1)) * 0.56), gx = (W - padL) / Math.max(rows.length, 1);
  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${W} ${h}`} role="img" aria-label="Attendance by day, stacked" className="chart">
        {[0, 1, 2, 3, 4].map((i) => { const y = padT + plotH - (i * step / top) * plotH; return <g key={i}><line x1={padL} x2={W} y1={y} y2={y} className="grid" /><text x={padL - 6} y={y + 3} textAnchor="end" className="axis">{i * step}</text></g>; })}
        {rows.map((r, i) => {
          const x = padL + i * gx + (gx - bw) / 2; let y = padT + plotH;
          return (
            <g key={i} onMouseEnter={() => setHov(i)} onMouseLeave={() => setHov(null)} onFocus={() => setHov(i)} onBlur={() => setHov(null)} tabIndex={0}>
              <rect x={padL + i * gx} y={padT} width={gx} height={plotH + padB} fill="transparent" />
              {keys.map((k, ki) => {
                const v = r[k] || 0; if (!v) return null;
                const hh = (v / top) * plotH; y -= hh;
                const first = keys.slice(ki + 1).every((kk) => !(r[kk] > 0));
                return <rect key={k} x={x} y={y + 1} width={bw} height={Math.max(0, hh - 2)} rx={first ? 4 : 1} fill={SERIES[k]} opacity={hov == null || hov === i ? 1 : 0.45} />;
              })}
              <text x={padL + i * gx + gx / 2} y={h - 7} textAnchor="middle" className={"axis" + (hov === i ? " on" : "")}>{r.label}</text>
            </g>
          );
        })}
      </svg>
      {hov != null && <div className="tip" style={{ left: `${((padL + hov * gx + gx / 2) / W) * 100}%` }}><b>{rows[hov].full || rows[hov].label}</b>{keys.map((k) => <div key={k}><i style={{ background: SERIES[k] }} />{SERIES_NAME[k]}<span>{rows[hov][k] || 0}</span></div>)}</div>}
    </div>
  );
}

// Area/line chart of a single measure; points: [{label, v, full}]
export function AreaChart({ points, h = 170, unit = "%", color = "var(--c-present)", max: fixedMax }) {
  const [hov, setHov] = useState(null);
  const W = 520, padL = 32, padB = 24, padT = 12, plotH = h - padB - padT;
  const vals = points.map((p) => p.v ?? 0);
  const max = fixedMax || Math.max(1, ...vals), n = points.length;
  const x = (i) => padL + (n < 2 ? (W - padL) / 2 : (i / (n - 1)) * (W - padL - 8));
  const y = (v) => padT + plotH - (v / max) * plotH;
  const pts = points.map((p, i) => [x(i), y(p.v ?? 0)]);
  const line = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
  const gid = "g" + Math.abs([...color].reduce((a, c) => a + c.charCodeAt(0), 0));
  const ticks = [0, 0.5, 1].map((t) => Math.round(max * t));
  const every = Math.ceil(n / 7);
  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${W} ${h}`} role="img" aria-label="Trend" className="chart" onMouseLeave={() => setHov(null)} onMouseMove={(e) => { const b = e.currentTarget.getBoundingClientRect(); const px = ((e.clientX - b.left) / b.width) * W; setHov(Math.max(0, Math.min(n - 1, Math.round(((px - padL) / (W - padL - 8)) * (n - 1))))); }}>
        <defs><linearGradient id={gid} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".28" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
        {ticks.map((t) => <g key={t}><line x1={padL} x2={W} y1={y(t)} y2={y(t)} className="grid" /><text x={padL - 6} y={y(t) + 3} textAnchor="end" className="axis">{t}{unit}</text></g>)}
        {n > 1 && <path d={`${line} L${pts.at(-1)[0]} ${padT + plotH} L${pts[0][0]} ${padT + plotH} Z`} fill={`url(#${gid})`} />}
        <path d={line} fill="none" stroke={color} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => i % every === 0 || i === n - 1 ? <text key={i} x={x(i)} y={h - 7} textAnchor="middle" className="axis">{p.label}</text> : null)}
        {hov != null && <g><line x1={x(hov)} x2={x(hov)} y1={padT} y2={padT + plotH} className="cross" /><circle cx={x(hov)} cy={y(points[hov].v ?? 0)} r="5" fill={color} stroke="var(--surface)" strokeWidth="2.5" /></g>}
      </svg>
      {hov != null && <div className="tip" style={{ left: `${(x(hov) / W) * 100}%` }}><b>{points[hov].full || points[hov].label}</b><div>{points[hov].v == null ? "No data" : `${points[hov].v}${unit}`}</div></div>}
    </div>
  );
}

// Horizontal progress/bars: rows [{label, v, max, note}]
export function HBars({ rows, color = "var(--c-present)" }) {
  return <div className="hbars">{rows.map((r) => <div key={r.label} className="hb"><span>{r.label}</span><div><i style={{ width: `${Math.min(100, (r.v / (r.max || 1)) * 100)}%`, background: color }} /></div><b>{r.note ?? r.v}</b></div>)}</div>;
}
