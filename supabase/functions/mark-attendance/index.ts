// supabase functions deploy mark-attendance
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type" };
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!;
  const user = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const { data: { user: u } } = await user.auth.getUser();
  if (!u) return new Response(JSON.stringify({ ok: false, error: "auth" }), { status: 401, headers: cors });
  const b = await req.json();
  if (!/^\d{6}$/.test(b.pin ?? "") || !["in", "out", "register"].includes(b.action)) return new Response(JSON.stringify({ ok: false, error: "input" }), { status: 400, headers: cors });
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data, error } = b.action === "register"
    ? await admin.rpc("register_device", { p_user: u.id, p_secret: b.device, p_label: b.label ?? "" })
    : await admin.rpc("mark_attendance", { p_user: u.id, p_pin: b.pin, p_device: b.device, p_lat: b.lat, p_lng: b.lng, p_action: b.action });
  return new Response(JSON.stringify(error ? { ok: false, error: "server" } : data), { headers: { ...cors, "Content-Type": "application/json" } });
});
