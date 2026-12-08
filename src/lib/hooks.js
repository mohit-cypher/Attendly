import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { supabase } from "../supabase.js";

export const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);

// Load async data with loading/error state and silent reload.
export function useLoad(fn, deps = []) {
  const [st, setSt] = useState({ data: null, loading: true, error: null });
  const tick = useRef(0);
  const run = useCallback(async (silent) => {
    const id = ++tick.current;
    if (!silent) setSt((s) => ({ ...s, loading: true }));
    try {
      const data = await fn();
      if (id === tick.current) setSt({ data, loading: false, error: null });
    } catch (e) {
      if (id === tick.current) setSt((s) => ({ data: s.data, loading: false, error: e?.message || String(e) }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { run(); }, [run]);
  return { ...st, reload: useCallback(() => run(true), [run]) };
}

export function useEvery(ms, fn) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => { const i = setInterval(() => ref.current(), ms); return () => clearInterval(i); }, [ms]);
}

export function useOnline() {
  const [on, setOn] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  useEffect(() => {
    const a = () => setOn(true), b = () => setOn(false);
    window.addEventListener("online", a); window.addEventListener("offline", b);
    return () => { window.removeEventListener("online", a); window.removeEventListener("offline", b); };
  }, []);
  return on;
}

// Sign out after a period without activity
export function useIdle(minutes, onIdle) {
  useEffect(() => {
    if (!minutes) return;
    let t;
    const reset = () => { clearTimeout(t); t = setTimeout(onIdle, minutes * 60000); };
    const ev = ["mousemove", "keydown", "click", "touchstart", "scroll"];
    ev.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    reset();
    return () => { clearTimeout(t); ev.forEach((e) => window.removeEventListener(e, reset)); };
  }, [minutes, onIdle]);
}

// Fetch every row of a query in pages of 1000
export async function fetchAll(build) {
  const size = 1000; let all = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await build(from, from + size - 1);
    if (error) throw error;
    all = all.concat(data || []);
    if (!data || data.length < size) break;
  }
  return all;
}

export async function callFn(name, body) {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    let msg = "Could not reach the server. Check your connection and try again.";
    try { const j = await error.context.json(); msg = j.error || j.message || msg; } catch { /* keep default */ }
    return { ok: false, error: msg };
  }
  return data;
}

export const q = async (promise) => { const { data, error } = await promise; if (error) throw error; return data; };

const KEY = "atd_device";
export const deviceSecret = () => {
  try {
    let d = localStorage.getItem(KEY);
    if (!d) { d = crypto.randomUUID() + crypto.randomUUID(); localStorage.setItem(KEY, d); }
    return d;
  } catch { return "no-storage-" + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2); }
};

export const getPosition = () => new Promise((ok, no) => {
  if (!navigator.geolocation) return no(new Error("unsupported"));
  navigator.geolocation.getCurrentPosition((p) => ok(p.coords), no, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
});
