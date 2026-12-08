import { supabase } from "../supabase.js";
import { fetchAll } from "./hooks.js";
import { attMap } from "./rules.js";
import { todayStr } from "./dates.js";

export const ATT_COLS = "id,user_id,day,check_in,check_out,in_dist_m,out_dist_m,status,remarks,source,corrected_by,corrected_at";

export const loadAttendance = (from, to, uid) => fetchAll((a, b) => {
  let q = supabase.from("attendance").select(ATT_COLS).gte("day", from).lte("day", to).order("day", { ascending: false }).order("check_in", { ascending: false });
  if (uid) q = q.eq("user_id", uid);
  return q.range(a, b);
});
export const loadLeaves = (from, to, uid) => fetchAll((a, b) => {
  let q = supabase.from("leaves").select("*").lte("from_date", to).gte("to_date", from).order("from_date", { ascending: false });
  if (uid) q = q.eq("user_id", uid);
  return q.range(a, b);
});

export const makeCtx = ({ attRows, leaves, office, hmap }) => ({ att: attMap(attRows), attRows, leaves, office, hmap, today: todayStr() });
export const DEVICE_COLS = "id,user_id,label,status,registered_at,last_seen,revoked_at,revoked_by,revoke_reason";
