import { useCallback, useEffect, useState } from "react";

const KEY = "atd_theme";
const read = () => { try { return localStorage.getItem(KEY) || "system"; } catch { return "system"; } };

export function applyTheme(mode) {
  const dark = mode === "dark" || (mode === "system" && window.matchMedia?.("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute("content", dark ? "#09131f" : "#0b1b2e");
}

export function useTheme() {
  const [mode, setMode] = useState(read);
  useEffect(() => {
    applyTheme(mode);
    if (mode !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const on = () => applyTheme("system");
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, [mode]);
  const set = useCallback((m) => { try { localStorage.setItem(KEY, m); } catch { /* private mode */ } setMode(m); }, []);
  const dark = typeof document !== "undefined" && document.documentElement.dataset.theme === "dark";
  return { mode, set, dark, toggle: () => set(dark ? "light" : "dark") };
}
applyTheme(read());
