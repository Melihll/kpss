import { BottomNavigation } from "./BottomNavigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { supabase } from "../../lib/supabase";
import { PageTransition } from "./PageTransition";
import { TopNavigation } from "./TopNavigation";
import { CoachDrawer, type CoachDrawerEntryContext } from "../CoachDrawer";
import { StudyTodayPanel } from "../StudyTodayPanel";
import { ApplicationAtmosphere } from "../motion/ApplicationAtmosphere";
import { useMotion } from "../motion/MotionPreference";
import { CoachCta } from "../today/CoachCta";

import "../today/today-v5.css";
import "../today/today-accepted.css";
import "../today/today-dashboard-refinement.css";
import "../today/responsive-today.css";
import "../today/mobile-header.css";

export function AppShell() {
  const { user, profile, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const userId = user?.id;
  const focusStorageKey = userId ? `kpss:active-focus:${userId}` : null;
  const [lockedUser, setLockedUser] = useState<string | undefined>(() => {
    try { return focusStorageKey && sessionStorage.getItem(focusStorageKey) === "1" ? userId : undefined; }
    catch { return undefined; }
  });
  const focusLocked = userId !== undefined && lockedUser === userId;
  const focus = location.pathname === "/session" || focusLocked;
  const today = location.pathname === "/" && !focus;
  const studyRoute = today || focus;
  const acceptedToday = today;
  const { reduced: motionOff, toggle: toggleMotion } = useMotion();
  const [coachContext, setCoachContext] = useState<CoachDrawerEntryContext | null>(null);
  const [hasProfile, setHasProfile] = useState<boolean | null>(null);

  const updateFocusLock = useCallback((locked: boolean) => {
    setLockedUser(locked ? userId : undefined);
    if (!focusStorageKey) return;
    try {
      if (locked) sessionStorage.setItem(focusStorageKey, "1");
      else sessionStorage.removeItem(focusStorageKey);
    } catch { /* The in-memory lock still works when storage is unavailable. */ }
  }, [focusStorageKey, userId]);

  useLayoutEffect(() => {
    if (focusLocked && location.pathname !== "/session") navigate("/session", { replace: true });
  }, [focusLocked, location.pathname, navigate]);

  useEffect(() => { if (focus) setCoachContext(null); }, [focus]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void supabase.from("exam_profiles").select("id").eq("user_id", user.id).eq("status", "active").maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) console.error("PROFILE_LOAD_FAILED", error);
        setHasProfile(Boolean(data));
      });
    return () => { active = false; };
  }, [user]);

  const displayName = useMemo(() => {
    const value = profile?.display_name?.trim() || (typeof user?.user_metadata?.display_name === "string" ? user.user_metadata.display_name.trim() : "");
    return value || user?.email?.split("@")[0] || "Öğrenci";
  }, [user, profile]);

  if (hasProfile === null) return <main className="shell-skeleton" aria-label="Yükleniyor"><div /><span /><span /><span /></main>;

  if (!hasProfile) return <main className="profile-required"><img className="profile-required-brand" src="/brand/kpss-kocum-icon.png" width={512} height={512} alt="KPSS Koçum" /><h1>Çalışma profili gerekli.</h1><p>Derslerini, haftalık zamanını ve kaynaklarını tanımla.</p><Link className="primary-action" to="/onboarding">Kurulumu Başlat</Link></main>;

  return <div className={`product-shell product-v5 ${today ? "today-v5" : ""} ${acceptedToday ? "today-v5--accepted v5-frosted-preview v5-theme-warm v5-type-geist v5-mobile-dedicated v5-mobile-live" : ""} ${motionOff ? "today-motion-off" : ""}`}>
    {!focus && (acceptedToday ? <div className="v5-atmosphere-pending" aria-hidden="true" /> : <ApplicationAtmosphere />)}
    <a className="product-skip" href="#product-main">İçeriğe geç</a>
    {!focus && <TopNavigation displayName={displayName} email={user?.email} coachBelow={today} action={today ? <CoachCta open={coachContext !== null} onCoach={() => setCoachContext("general")} /> : undefined} onCoach={() => setCoachContext("general")} onSignOut={signOut} />}
    <main id="product-main" tabIndex={-1} className={`route-stage ${focus ? "is-focus-route" : ""}`}>
      <StudyTodayPanel focus={focus} visible={studyRoute} acceptedToday={acceptedToday} displayName={displayName} motionOff={motionOff} onToggleMotion={toggleMotion} onCoach={setCoachContext} onFocusLockChange={updateFocusLock} />
      {!studyRoute && <PageTransition><Outlet /></PageTransition>}
    </main>
    {!focus && <BottomNavigation hidden={coachContext !== null} />}
    <CoachDrawer open={coachContext !== null} entryContext={coachContext ?? "general"} onClose={() => setCoachContext(null)} />
  </div>;
}
