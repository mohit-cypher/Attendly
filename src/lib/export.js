import { fmtDate } from "./dates.js";

export function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const safe = (v) => (v == null ? "" : String(v));
// Neutralise spreadsheet formulas in exported text
const guard = (s) => (/^[=+\-@\t\r]/.test(s) && isNaN(Number(s)) ? "'" + s : s);

export function exportCsv(name, columns, rows) {
  const esc = (v) => { const s = guard(safe(v)); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const text = "﻿" + [columns, ...rows].map((r) => r.map(esc).join(",")).join("\r\n");
  download(new Blob([text], { type: "text/csv;charset=utf-8" }), name + ".csv");
}

export async function exportXlsx(name, columns, rows, sheet = "Report") {
  const { default: write } = await import("write-excel-file");
  const data = [columns.map((c) => ({ value: c, fontWeight: "bold", backgroundColor: "#0f9d8c", color: "#ffffff" })), ...rows.map((r) => r.map((v) => (typeof v === "number" ? { value: v, type: Number } : { value: guard(safe(v)), type: String })))];
  await write(data, { fileName: name + ".xlsx", sheet, stickyRowsCount: 1, columns: columns.map((c, i) => ({ width: Math.min(40, Math.max(c.length + 2, ...rows.slice(0, 200).map((r) => safe(r[i]).length + 2))) })) });
}

export async function exportPdf(name, title, subtitle, columns, rows) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ orientation: columns.length > 7 ? "landscape" : "portrait", unit: "pt", format: "a4" });
  doc.setFontSize(16); doc.setTextColor(11, 27, 46); doc.text(title, 40, 44);
  doc.setFontSize(9); doc.setTextColor(100); doc.text(subtitle, 40, 60);
  autoTable(doc, { head: [columns], body: rows.map((r) => r.map(safe)), startY: 74, styles: { fontSize: 8, cellPadding: 4 }, headStyles: { fillColor: [15, 157, 140] }, alternateRowStyles: { fillColor: [244, 248, 250] }, margin: { left: 40, right: 40 },
    didDrawPage: () => { doc.setFontSize(8); doc.setTextColor(140); doc.text("Attendly · " + new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }), 40, doc.internal.pageSize.getHeight() - 20); } });
  doc.save(name + ".pdf");
}

export function printTable(title, subtitle, columns, rows) {
  const w = window.open("", "_blank");
  if (!w) return false;
  const e = (s) => safe(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  w.document.write(`<!doctype html><title>${e(title)}</title><style>body{font:12px system-ui,sans-serif;margin:24px;color:#0b1b2e}h1{font-size:18px;margin:0}p{color:#667;margin:4px 0 14px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #d5dde5;padding:5px 7px;text-align:left}th{background:#e7f6f3}</style><h1>${e(title)}</h1><p>${e(subtitle)}</p><table><thead><tr>${columns.map((c) => `<th>${e(c)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${e(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
  w.document.close(); w.focus(); setTimeout(() => w.print(), 300);
  return true;
}

// ---------- Holiday import ----------
export function parseCsv(text) {
  const rows = []; let row = [], cur = "", q = false;
  text = text.replace(/^﻿/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === "," || c === ";" || c === "\t") { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cur); rows.push(row); row = []; cur = ""; }
    else cur += c;
  }
  if (cur !== "" || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((x) => String(x).trim() !== ""));
}

const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n) => String(n).padStart(2, "0");
const valid = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d; };
export function parseDay(v) {
  if (v == null || v === "") return null;
  if (v instanceof Date) { // read-excel-file returns UTC-based dates
    return isNaN(v) ? null : `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())}`;
  }
  const s = String(v).trim();
  let m;
  if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) return valid(+m[1], +m[2], +m[3]) ? `${m[1]}-${pad(m[2])}-${pad(m[3])}` : null;
  if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/))) { const y = m[3].length === 2 ? 2000 + +m[3] : +m[3]; return valid(y, +m[2], +m[1]) ? `${y}-${pad(m[2])}-${pad(m[1])}` : null; }
  if ((m = s.match(/^(\d{1,2})[ -]([A-Za-z]{3,9})[ -,]*(\d{4})$/))) { const mo = MON[m[2].slice(0, 4).toLowerCase()] || MON[m[2].slice(0, 3).toLowerCase()]; return mo && valid(+m[3], mo, +m[1]) ? `${m[3]}-${pad(mo)}-${pad(m[1])}` : null; }
  if ((m = s.match(/^([A-Za-z]{3,9}) (\d{1,2}),? (\d{4})$/))) { const mo = MON[m[1].slice(0, 3).toLowerCase()]; return mo && valid(+m[3], mo, +m[2]) ? `${m[3]}-${pad(mo)}-${pad(m[2])}` : null; }
  return null;
}

// Returns {rows:[{line, day, name, error}], error}
export async function parseHolidayFile(file) {
  if (file.size > 2 * 1024 * 1024) return { rows: [], error: "The file is larger than 2 MB." };
  const ext = file.name.split(".").pop().toLowerCase();
  let table;
  try {
    if (ext === "csv" || ext === "txt") table = parseCsv(await file.text());
    else if (ext === "xlsx") { const { default: read } = await import("read-excel-file"); table = await read(file); }
    else return { rows: [], error: "Use a .csv or .xlsx file. For older .xls files, open them in Excel and save as .xlsx." };
  } catch { return { rows: [], error: "This file could not be read. Check that it is a valid spreadsheet." }; }
  if (!table.length) return { rows: [], error: "The file is empty." };
  const head = table[0].map((c) => String(c ?? "").trim().toLowerCase());
  let di = head.findIndex((h) => /date|day/.test(h)), ni = head.findIndex((h) => /name|holiday|occasion|description|title/.test(h));
  let start = 1;
  if (di < 0 || ni < 0) { // no recognisable header: first column date, second name
    if (parseDay(table[0][0]) || parseDay(table[0][1])) { start = 0; di = parseDay(table[0][0]) ? 0 : 1; ni = di === 0 ? 1 : 0; }
    else return { rows: [], error: 'Could not find "Date" and "Name" columns. Use the template for the right layout.' };
  }
  const seen = new Set();
  const rows = table.slice(start).filter((r) => r.some((c) => c != null && String(c).trim() !== "")).slice(0, 400).map((r, i) => {
    const day = parseDay(r[di]), name = String(r[ni] ?? "").trim().replace(/\s+/g, " ");
    let error = null;
    if (!day) error = "Date not recognised (use DD/MM/YYYY or YYYY-MM-DD)";
    else if (!name) error = "Name is missing";
    else if (name.length > 80) error = "Name is longer than 80 characters";
    else if (seen.has(day)) error = "Date appears twice in the file";
    if (day) seen.add(day);
    return { line: i + start + 1, day, name, error };
  });
  return { rows, error: rows.length ? null : "No holiday rows found." };
}

export const holidayTemplateCsv = () => exportCsv("holiday-template", ["Date", "Holiday name"], [["2027-01-26", "Republic Day"], ["2027-08-15", "Independence Day"], ["2027-10-02", "Gandhi Jayanti"]]);
export const dispDay = fmtDate;
