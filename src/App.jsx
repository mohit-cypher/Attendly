import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase, configured } from "./supabase.js";
import { AppCtx, fetchAll, useIdle, useLoad } from "./lib/hooks.js";
import { holidayMap } from "./lib/rules.js";
import { useTheme } from "./lib/theme.js";
import { Spinner, ToastHost, useToast } from "./components/ui.jsx";
import { Blocked, Login, MfaChallenge, NewPassword, SetupScreen } from "./pages/Auth.jsx";
import Shell from "./components/Shell.jsx";
import AdminHome from "./pages/admin/Overview.jsx";
import Employees from "./pages/admin/Employees.jsx";
import Attendance from "./pages/admin/Attendance.jsx";
import Devices from "./pages/admin/Devices.jsx";
import OfficePage from "./pages/admin/Office.jsx";
import LeaveHolidays from "./pages/admin/LeaveHolidays.jsx";
import Reports from "./pages/admin/Reports.jsx";
import Security from "./pages/admin/Security.jsx";
import Settings from "./pages/admin/Settings.jsx";
import EmpHome from "./pages/employee/Home.jsx";
import CheckIn from "./pages/employee/CheckIn.jsx";
import History from "./pages/employee/History.jsx";
import EmpLeave from "./pages/employee/Leave.jsx";
import EmpDevice from "./pages/employee/Device.jsx";
import Inbox from "./pages/employee/Inbox.jsx";
import Profile from "./pages/employee/Profile.jsx";

export const ADMIN_PAGES = {
  overview: AdminHome, employees: Employees, attendance: Attendance, devices: Devices, office: OfficePage,
  leave: LeaveHolidays, reports: Reports, security: Security, settings: Settings,
};
export const EMP_PAGES = { home: EmpHome, checkin: CheckIn, history: History, leave: EmpLeave, device: EmpDevice, inbox: Inbox, profile: Profile };

function useHashPage(valid, fallback) {
  const read = () => { const h = window.location.hash.replace(/^#\/?/, "").split("?")[0]; return valid.includes(h) ? h : fallback; };
  const [page, setPage] = useState(read);
  useEffect(() => { const f = () => setPage(read()); window.addEventListener("hashchange", f); return () => window.removeEventListener("hashchange", f); }, []); // eslint-disable-line
  const go = useCallback((p) => { window.location.hash = "/" + p; window.scrollTo(0, 0); }, []);
  return [page, go];
}

function Session({ session }) {
  const theme = useTheme();
  const toast = useToast();
  const uid = session.user.id;
  const me = useLoad(async () => { const { data, error } = await supabase.from("profiles").select("*").eq("id", uid).maybeSingle(); if (error) throw error; return data; }, [uid]);
  const [aal, setAal] = useState(null);
  const [mustChange, setMustChange] = useState(null);

  const checkAal = useCallback(async () => { const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel(); setAal(data || { currentLevel: "aal1", nextLevel: "aal1" }); }, []);
  useEffect(() => { checkAal(); }, [checkAal, uid]);

  const profile = me.data;
  const isAdmin = profile && (profile.role === "super_admin" || profile.role === "hr_admin");
  const signOut = useCallback(() => supabase.auth.signOut(), []);
  useIdle(isAdmin ? 15 : 0, signOut);

  const core = useLoad(async () => {
    if (!profile || !profile.active) return null;
    const [office, hol, profs] = await Promise.all([
      supabase.from("office").select("*").eq("id", 1).single(),
      supabase.from("holidays").select("*").order("day"),
      isAdmin ? fetchAll((a, b) => supabase.from("profiles").select("*").order("full_name").range(a, b)) : Promise.resolve([profile]),
    ]);
    if (office.error) throw office.error;
    return { office: office.data, holidays: hol.data || [], profiles: profs };
  }, [profile?.id, profile?.active, isAdmin]);

  const [adminPage, goAdmin] = useHashPage(Object.keys(ADMIN_PAGES), "overview");
  const [empPage, goEmp] = useHashPage(Object.keys(EMP_PAGES), "home");

  const value = useMemo(() => profile && core.data ? ({
    me: profile, isAdmin, isSuper: profile.role === "super_admin", office: core.data.office, holidays: core.data.holidays, hmap: holidayMap(core.data.holidays),
    profiles: core.data.profiles, reloadCore: core.reload, reloadMe: me.reload, theme, toast, signOut, go: isAdmin ? goAdmin : goEmp, page: isAdmin ? adminPage : empPage,
  }) : null, [profile, core.data, isAdmin, theme, toast, adminPage, empPage]); // eslint-disable-line

  if (me.loading || aal == null) return <div className="boot"><Spinner label="Signing you in" /></div>;
  if (me.error) return <Blocked title="Could not load your account" text={me.error} />;
  if (!profile) return <Blocked title="No staff profile" text="You are signed in, but no staff profile exists for this email. Ask your admin to add you." />;
  if (!profile.active) return <Blocked title="Account inactive" text="Your account has been deactivated. Please contact your admin." />;
  if (isAdmin && aal.nextLevel === "aal2" && aal.currentLevel !== "aal2") return <MfaChallenge onDone={checkAal} />;
  if (profile.must_change_pw && mustChange !== false) return <NewPassword forced onDone={() => { setMustChange(false); me.reload(); }} />;
  if (core.loading && !core.data) return <div className="boot"><Spinner label="Loading workspace" /></div>;
  if (core.error && !core.data) return <Blocked title="Could not load the workspace" text={core.error} />;
  if (!value) return <div className="boot"><Spinner /></div>;

  const Page = isAdmin ? ADMIN_PAGES[adminPage] : EMP_PAGES[empPage];
  return <AppCtx.Provider value={value}><Shell><Page key={isAdmin ? adminPage : empPage} /></Shell></AppCtx.Provider>;
}

function Root() {
  const [session, setSession] = useState(undefined);
  const [recovery, setRecovery] = useState(false);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((ev, s) => {
      if (ev === "PASSWORD_RECOVERY") setRecovery(true);
      setSession(s);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  if (!configured) return <SetupScreen />;
  if (session === undefined) return <div className="boot"><Spinner /></div>;
  if (!session) return <Login />;
  if (recovery) return <NewPassword onDone={() => { setRecovery(false); window.location.hash = ""; }} />;
  return <Session session={session} />;
}

export default function App() { return <ToastHost><Root /></ToastHost>; }
