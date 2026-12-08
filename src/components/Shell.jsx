import { useState } from "react";
import { supabase } from "../supabase.js";
import { useApp, useEvery, useLoad, useOnline } from "../lib/hooks.js";
import { Avatar, Icon } from "./ui.jsx";
import { Brand } from "../pages/Auth.jsx";
import { fmtLong, todayStr } from "../lib/dates.js";

const ADMIN_NAV = [
  ["overview", "Overview", "home"], ["employees", "Employees", "users"], ["attendance", "Attendance", "clock"], ["devices", "Devices", "phone"],
  ["office", "Office location", "pin"], ["leave", "Leave and holidays", "cal"], ["reports", "Reports", "chart"], ["security", "Security and activity", "shield"], ["settings", "Settings", "gear"],
];
const EMP_NAV = [["home", "Home", "home"], ["checkin", "Check in", "check"], ["history", "My attendance", "cal"], ["leave", "Leave", "file"], ["device", "My device", "phone"], ["inbox", "Notifications", "bell"], ["profile", "Profile", "user"]];
const EMP_TABS = [["home", "Home", "home"], ["checkin", "Check in", "check"], ["history", "History", "cal"], ["leave", "Leave", "file"], ["profile", "Profile", "user"]];
export const TITLES = { overview: "Overview", employees: "Employees", attendance: "Attendance", devices: "Devices", office: "Office location", leave: "Leave and holidays", reports: "Reports", security: "Security and activity", settings: "Settings", home: "Home", checkin: "Check in", history: "My attendance", device: "My device", inbox: "Notifications", profile: "Profile" };

export default function Shell({ children }) {
  const app = useApp(); const { me, isAdmin, office, theme, page, go, signOut } = app;
  const [open, setOpen] = useState(false);
  const online = useOnline();
  const counts = useLoad(async () => {
    if (isAdmin) {
      const [a, b] = await Promise.all([supabase.from("leaves").select("id", { count: "exact", head: true }).eq("status", "pending"), supabase.from("device_requests").select("id", { count: "exact", head: true }).eq("status", "pending")]);
      return { leave: a.count || 0, devices: b.count || 0 };
    }
    const n = await supabase.from("notifications").select("id", { count: "exact", head: true }).eq("read", false);
    return { inbox: n.count || 0 };
  }, [isAdmin]);
  useEvery(60000, () => counts.reload());
  const c = counts.data || {};
  const badge = (k) => c[k] || 0;
  const nav = isAdmin ? ADMIN_NAV : EMP_NAV;
  const pendingTotal = isAdmin ? badge("leave") + badge("devices") : badge("inbox");
  const bellTo = isAdmin ? (badge("devices") ? "devices" : badge("leave") ? "leave" : "security") : "inbox";
  const nextTheme = theme.dark ? "light" : "dark";

  return (
    <div className={"app" + (isAdmin ? " admin" : " emp")}>
      {!online && <div className="offline" role="status"><Icon n="wifiOff" s={16} />You are offline. Check-in needs a connection, so reconnect to continue.</div>}
      <div className={"scrim-nav" + (open ? " on" : "")} onClick={() => setOpen(false)} />
      <aside className={"side" + (open ? " open" : "")} aria-label="Main navigation">
        <Brand light />
        <div className="ws">
          <span className="ws-logo">{office?.logo_url ? <img src={office.logo_url} alt="" /> : <Icon n="building" s={18} />}</span>
          <div><b>{office?.name || "Head Office"}</b><small>{isAdmin ? (me.role === "super_admin" ? "Super admin" : "HR admin") : "Employee portal"}</small></div>
        </div>
        <nav>
          {nav.map(([k, l, ic]) => (
            <button key={k} className={page === k ? "on" : ""} aria-current={page === k ? "page" : undefined} onClick={() => { go(k); setOpen(false); }}>
              <Icon n={ic} s={18} /><span>{l}</span>{badge(k) > 0 && <em>{badge(k)}</em>}
            </button>
          ))}
        </nav>
        <div className="side-foot">
          <div className="me"><Avatar p={me} size={34} /><div><b>{me.full_name}</b><small>{me.emp_code}</small></div></div>
          <button onClick={signOut} className="signout"><Icon n="logout" s={17} /><span>Sign out</span></button>
        </div>
      </aside>

      <div className="main">
        <header className="top">
          <button className="icon-btn menu-btn" onClick={() => setOpen(true)} aria-label="Open menu"><Icon n="menu" /></button>
          <div className="top-t"><b>{TITLES[page]}</b><small>{fmtLong(todayStr())}</small></div>
          <div className="top-a">
            <button className="icon-btn" onClick={() => theme.set(nextTheme)} aria-label={`Switch to ${nextTheme} theme`} title={`Switch to ${nextTheme} theme`}><Icon n={theme.dark ? "sun" : "moon"} /></button>
            <button className="icon-btn bell" onClick={() => go(bellTo)} aria-label={pendingTotal ? `${pendingTotal} items need attention` : "Notifications"}><Icon n="bell" />{pendingTotal > 0 && <i>{pendingTotal > 9 ? "9+" : pendingTotal}</i>}</button>
            <button className="top-me" onClick={() => go(isAdmin ? "settings" : "profile")} aria-label="Your profile"><Avatar p={me} size={34} /></button>
          </div>
        </header>
        <div className="content" key={page}>{children}</div>
      </div>

      {!isAdmin && (
        <nav className="tabbar" aria-label="Quick navigation">
          {EMP_TABS.map(([k, l, ic]) => <button key={k} className={(page === k ? "on " : "") + (k === "checkin" ? "mid" : "")} onClick={() => go(k)} aria-current={page === k ? "page" : undefined}><span><Icon n={ic} s={k === "checkin" ? 24 : 20} />{k === "profile" && badge("inbox") > 0 && <i />}</span><small>{l}</small></button>)}
        </nav>
      )}
    </div>
  );
}
