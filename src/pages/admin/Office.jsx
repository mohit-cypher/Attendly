import { useState } from "react";
import { supabase } from "../../supabase.js";
import { q, useApp, useLoad } from "../../lib/hooks.js";
import { addDays, fmtDateTime, todayStr } from "../../lib/dates.js";
import { actionLabel, describe } from "../../lib/labels.js";
import { Card, Chip, Empty, Field, Icon, PageHead, useToast } from "../../components/ui.jsx";

export default function OfficePage() {
  const { office, reloadCore, profiles } = useApp(); const toast = useToast();
  const [f, setF] = useState({ name: office.name || "", address: office.address || "", lat: String(office.lat), lng: String(office.lng), radius_m: String(office.radius_m), max_accuracy_m: String(office.max_accuracy_m ?? 150) });
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const byId = new Map(profiles.map((p) => [p.id, p]));
  const fails = useLoad(() => q(supabase.from("activity_log").select("*").in("action", ["outside_radius", "location_invalid", "location_accuracy", "unregistered_device_attempt"]).gte("created_at", addDays(todayStr(), -14) + "T00:00:00+05:30").order("created_at", { ascending: false }).limit(30)), []);
  const lat = Number(f.lat), lng = Number(f.lng), okc = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && f.lat !== "" && f.lng !== "";
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const locate = () => { if (!navigator.geolocation) return toast("This browser cannot share its location.", "bad"); navigator.geolocation.getCurrentPosition((p) => setF((x) => ({ ...x, lat: p.coords.latitude.toFixed(6), lng: p.coords.longitude.toFixed(6) })), () => toast("Location was blocked. Allow it in the browser, or type the coordinates.", "bad"), { enableHighAccuracy: true, timeout: 15000 }); };
  const save = async (e) => {
    e.preventDefault(); setErr("");
    const r = Number(f.radius_m), a = Number(f.max_accuracy_m);
    if (!okc) return setErr("Enter a valid latitude (-90 to 90) and longitude (-180 to 180).");
    if (!(r >= 10 && r <= 5000)) return setErr("The radius must be between 10 and 5000 metres.");
    if (!(a >= 20 && a <= 1000)) return setErr("GPS accuracy limit must be between 20 and 1000 metres.");
    setBusy(true);
    const { error } = await supabase.from("office").update({ name: f.name.trim() || "Head Office", address: f.address.trim() || null, lat, lng, radius_m: r, max_accuracy_m: a }).eq("id", 1);
    setBusy(false); if (error) return setErr(error.message);
    await reloadCore(); toast("Office location saved");
  };
  const d = 0.004, map = okc ? `https://www.openstreetmap.org/export/embed.html?bbox=${lng - d},${lat - d},${lng + d},${lat + d}&layer=mapnik&marker=${lat},${lng}` : null;
  return (
    <div className="page">
      <PageHead title="Office location" sub="Staff can only check in inside this circle" />
      <div className="grid-2 tall">
        <Card title="Location and radius" icon="pin">
          <form onSubmit={save} className="grid2">
            <Field label="Office name"><input value={f.name} onChange={set("name")} maxLength={80} /></Field>
            <Field label="Address"><input value={f.address} onChange={set("address")} maxLength={200} placeholder="Street, area, Delhi" /></Field>
            <Field label="Latitude"><input inputMode="decimal" value={f.lat} onChange={set("lat")} /></Field>
            <Field label="Longitude"><input inputMode="decimal" value={f.lng} onChange={set("lng")} /></Field>
            <Field label="Allowed radius (metres)" hint="Most offices use 50 to 150 m."><input inputMode="numeric" value={f.radius_m} onChange={set("radius_m")} /></Field>
            <Field label="Weakest GPS accuracy allowed (metres)" hint="Readings less precise than this are refused."><input inputMode="numeric" value={f.max_accuracy_m} onChange={set("max_accuracy_m")} /></Field>
            {err && <div className="alert bad span2" role="alert"><Icon n="alert" /><p>{err}</p></div>}
            <div className="span2 btn-row"><button type="button" className="btn" onClick={locate}><Icon n="pin" s={16} />Use my current location</button><button className="btn primary" disabled={busy}>{busy ? "Saving…" : "Save location"}</button></div>
          </form>
        </Card>
        <Card title="Map" icon="building" sub="Stand in the office when you tap “Use my current location” for the best result." pad={false}>
          {map ? <iframe className="map" title="Office on map" src={map} loading="lazy" referrerPolicy="no-referrer" /> : <Empty icon="pin" title="Enter coordinates to see the map" />}
          <div className="map-foot">The check-in circle is {f.radius_m || "?"} m around the pin. Zoom the map to judge how much of the building it covers.</div>
        </Card>
      </div>
      <Card title="Blocked attempts, last 14 days" icon="shield" sub="Check-ins refused because of place, GPS or phone" pad={false}>
        {fails.loading ? null : (fails.data || []).length === 0 ? <Empty icon="check" title="No blocked attempts" text="Everyone who tried was in the right place." /> :
          <div className="table-wrap"><table className="tbl"><thead><tr><th>When</th><th>Employee</th><th>What happened</th><th className="hide-sm">Details</th></tr></thead><tbody>{fails.data.map((a) => <tr key={a.id}><td>{fmtDateTime(a.created_at)}</td><td>{byId.get(a.target || a.actor)?.full_name || "—"}</td><td><Chip tone="warn">{actionLabel(a.action)}</Chip></td><td className="hide-sm">{describe(a)}</td></tr>)}</tbody></table></div>}
      </Card>
    </div>
  );
}
