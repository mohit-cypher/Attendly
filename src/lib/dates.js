// All dates in Attendly are Indian Standard Time (IST, UTC+05:30).
const OFF = 19800000;
export const todayStr = () => new Date(Date.now() + OFF).toISOString().slice(0, 10);
export const dayOf = (ts) => new Date(new Date(ts).getTime() + OFF).toISOString().slice(0, 10);
export const addDays = (s, n) => { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const dow = (s) => new Date(s + "T00:00:00Z").getUTCDay();
export const istMin = (ts) => { const d = new Date(new Date(ts).getTime() + OFF); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
export const timeMin = (t) => { const [h, m] = String(t || "0:0").split(":"); return Number(h) * 60 + Number(m); };
export const eachDay = (a, b) => { const out = []; for (let d = a; d <= b; d = addDays(d, 1)) out.push(d); return out; };
export const monthStart = (s) => s.slice(0, 8) + "01";
export const monthEnd = (s) => { const d = new Date(s.slice(0, 8) + "01T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCDate(0); return d.toISOString().slice(0, 10); };
export const addMonths = (s, n) => { const d = new Date(s.slice(0, 8) + "01T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };
export const weekStart = (s) => addDays(s, -((dow(s) + 6) % 7)); // Monday

export const fmtTime = (ts) => ts ? new Date(ts).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }).toUpperCase() : "—";
export const fmtDate = (s) => s ? new Date(s + "T00:00:00Z").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "—";
export const fmtShort = (s) => s ? new Date(s + "T00:00:00Z").toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" }) : "—";
export const fmtWeekday = (s) => new Date(s + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
export const fmtWd3 = (s) => new Date(s + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });
export const fmtLong = (s) => new Date(s + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "long", day: "2-digit", month: "long", year: "numeric", timeZone: "UTC" });
export const fmtMonth = (s) => new Date(s + "T00:00:00Z").toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
export const fmtDateTime = (ts) => ts ? `${fmtShort(dayOf(ts))}, ${fmtTime(ts)}` : "—";
export const timeInput = (ts) => { if (!ts) return ""; const m = istMin(ts); return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
export const istIso = (day, hhmm) => `${day}T${hhmm}:00+05:30`;
export const ago = (ts) => { const s = Math.max(0, (Date.now() - new Date(ts)) / 1000); if (s < 60) return "just now"; if (s < 3600) return `${Math.floor(s / 60)} min ago`; if (s < 86400) return `${Math.floor(s / 3600)} h ago`; return `${Math.floor(s / 86400)} d ago`; };
export const hoursBetween = (a, b) => (a && b ? (new Date(b) - new Date(a)) / 36e5 : null);
export const durLabel = (h) => (h == null ? "—" : `${Math.floor(h)}h ${String(Math.round((h % 1) * 60)).padStart(2, "0")}m`);
export const minLabel = (m) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m} min`);
