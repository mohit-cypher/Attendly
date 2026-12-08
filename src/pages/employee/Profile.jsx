import { useRef, useState } from "react";
import { supabase } from "../../supabase.js";
import { useApp } from "../../lib/hooks.js";
import { fmtDate } from "../../lib/dates.js";
import { loginName } from "../../lib/labels.js";
import { uploadAvatar } from "../../lib/image.js";
import { Avatar, Card, Field, Icon, PageHead, Segmented, useToast } from "../../components/ui.jsx";
import { ChangePassword } from "../admin/Settings.jsx";

export default function Profile() {
  const { me, theme, signOut, reloadMe, reloadCore } = useApp(); const toast = useToast(); const ref = useRef();
  const [mobile, setMobile] = useState(me.mobile || ""), [busy, setBusy] = useState(false);
  const save = async (photo) => {
    if (mobile && !/^[0-9+() -]{7,20}$/.test(mobile)) return toast("Enter a valid mobile number.", "bad");
    setBusy(true); const { error } = await supabase.rpc("update_my_profile", { p_mobile: mobile || null, p_photo: photo ?? me.photo_url ?? null }); setBusy(false);
    if (error) return toast(error.message, "bad"); await reloadCore(); reloadMe(); toast("Profile saved");
  };
  const pick = async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; try { await save(await uploadAvatar(me.id, f)); } catch (x) { toast(x.message, "bad"); } };
  return (
    <div className="page narrow">
      <PageHead title="Profile" />
      <Card>
        <div className="logo-row"><div className="dr-photo"><Avatar p={me} size={84} ring /><button className="icon-btn cam" onClick={() => ref.current.click()} aria-label="Change photo"><Icon n="camera" s={15} /></button><input ref={ref} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={pick} /></div><div><h2 className="name">{me.full_name}</h2><p className="muted">{me.title || "Employee"}{me.dept ? " · " + me.dept : ""}</p></div></div>
        <dl className="kv"><div><dt>Employee ID</dt><dd>{me.emp_code}</dd></div><div><dt>Sign-in</dt><dd>{loginName(me)}</dd></div><div><dt>Joined</dt><dd>{fmtDate(me.joined)}</dd></div></dl>
        <Field label="Mobile number" hint="Only you and your admin can see this."><input inputMode="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} /></Field>
        <div className="foot-a"><button className="btn primary" disabled={busy || mobile === (me.mobile || "")} onClick={() => save()}>Save</button></div>
        <p className="muted sm">To change your name, email or department, ask your admin.</p>
      </Card>
      <Card title="Appearance" icon="sun"><Segmented value={theme.mode} onChange={theme.set} options={[["light", "Light"], ["dark", "Dark"], ["system", "Match device"]]} /></Card>
      <Card title="Change password" icon="lock"><ChangePassword /></Card>
      <button className="btn lg block" onClick={signOut}><Icon n="logout" s={18} />Sign out</button>
    </div>
  );
}
