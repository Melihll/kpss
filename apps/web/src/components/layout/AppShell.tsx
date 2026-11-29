import { BottomNavigation } from "./BottomNavigation";
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useState, type SyntheticEvent } from "react";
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
import { createWeeklyStudyStore, WeeklyStudyScope } from "../../hooks/useWeeklyStudyView";
import { preloadProductRoute } from "../../product-routes";
import { createProductReads, ProductReadScope, type ProductScope } from "../../hooks/useProductReads";
import { readResourceLibrary } from "../../hooks/useResourceDiscovery";
import { readRoadmapMonth } from "../../hooks/useRoadmapMonthTasks";
import { readProgressHistory } from "../../hooks/useProgressInsights";
import { istanbulCalendarDay } from "../../lib/exam-countdown";
import { validProgressDate } from "../../lib/progress-insights";

import "../today/today-v5.css";
import "../today/today-accepted.css";
import "../today/today-dashboard-refinement.css";
import "../today/responsive-today.css";
import "../today/mobile-header.css";

function warmRoute(href: string, scope: ProductScope) {
  preloadProductRoute(href);
  const today = istanbulCalendarDay();
  if (href === "/roadmap") {
    const month = today.slice(0, 7);
    void scope.reads.read(`roadmap-month:${month}`, () => readRoadmapMonth(scope, month));
  } else if (href === "/resources") {
    void scope.reads.read("resource-library", () => readResourceLibrary(scope));
  } else if (href === "/progress") {
    void scope.reads.read(`progress-history:${today}`, () => readProgressHistory(scope, today));
  }
}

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
  const [resolvedProfile, setResolvedProfile] = useState<{ ownerId: string; profileId: string | null; examDate: string | null }>();
  const currentProfile = resolvedProfile?.ownerId === userId ? resolvedProfile : undefined;
  const profileId = currentProfile?.profileId;
  const examDate = currentProfile?.examDate ?? null;
  const weeklyStore = useMemo(() => userId && profileId ? createWeeklyStudyStore(userId, profileId) : null, [userId, profileId]);
  const productScope = useMemo(() => userId && profileId
    ? { userId, profileId, examDate, reads: createProductReads() } : null, [userId, profileId, examDate]);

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
    if (!userId) return;
    let active = true;
    let request = 0;
    function verifyProfile() {
      const attempt = ++request;
      void supabase.from("exam_profiles").select("id,target_exam_date,exam_editions(exam_date)").eq("user_id", userId!).eq("status", "active").maybeSingle()
        .then(({ data, error }) => {
          if (!active || attempt !== request) return;
          if (error) {
            console.error("PROFILE_LOAD_FAILED", error);
            setResolvedProfile(current => current?.ownerId === userId ? current : { ownerId: userId!, profileId: null, examDate: null });
            return;
          }
          const edition = Array.isArray(data?.exam_editions) ? data.exam_editions[0] : data?.exam_editions;
          const date = data?.target_exam_date ?? edition?.exam_date;
          setResolvedProfile({ ownerId: userId!, profileId: data?.id ?? null, examDate: validProgressDate(date) ? date : null });
        });
    }
    verifyProfile();
    const onProfileChanged = () => { setResolvedProfile(undefined); verifyProfile(); };
    window.addEventListener("focus", verifyProfile);
    window.addEventListener("kpss:profile-changed", onProfileChanged);
    return () => {
      active = false;
      window.removeEventListener("focus", verifyProfile);
      window.removeEventListener("kpss:profile-changed", onProfileChanged);
    };
  }, [userId]);

  useEffect(() => {
    if (!weeklyStore) return;
    let refresh: number | undefined;
    const invalidate = () => {
      weeklyStore.invalidate();
      window.clearTimeout(refresh);
      refresh = window.setTimeout(() => weeklyStore.refreshActive(), 0);
    };
    const refreshOnFocus = () => weeklyStore.refreshActive(true);
    window.addEventListener("kpss:execution-changed", invalidate);
    window.addEventListener("focus", refreshOnFocus);
    return () => {
      window.clearTimeout(refresh);
      window.removeEventListener("kpss:execution-changed", invalidate);
      window.removeEventListener("focus", refreshOnFocus);
      weeklyStore.invalidate();
    };
  }, [weeklyStore]);

  useEffect(() => {
    if (!productScope) return;
    const { reads } = productScope;
    let timer: number | undefined;
    const refresh = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => reads.invalidate(), 0);
    };
    const refreshMaterial = () => reads.invalidate(key => key === "resource-page-marks" || key === "resource-library" || key === "roadmap");
    window.addEventListener("kpss:execution-changed", refresh);
    window.addEventListener("kpss:material-changed", refreshMaterial);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("kpss:execution-changed", refresh);
      window.removeEventListener("kpss:material-changed", refreshMaterial);
      window.removeEventListener("focus", refresh);
    };
  }, [productScope]);

  useEffect(() => {
    if (!today || !productScope || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const primary = window.setTimeout(() => {
      preloadProductRoute("/week");
      warmRoute("/roadmap", productScope);
    }, 350);
    const secondary = window.setTimeout(() => {
      warmRoute("/resources", productScope);
      preloadProductRoute("/progress");
    }, 900);
    return () => { window.clearTimeout(primary); window.clearTimeout(secondary); };
  }, [today, productScope]);

  function onNavigationIntent(event: SyntheticEvent) {
    if (!productScope || !(event.target instanceof Element)) return;
    const link = event.target.closest<HTMLAnchorElement>(".application-nav a[href], .v5-bottom-nav a[href]");
    const href = link?.getAttribute("href");
    if (href) warmRoute(href, productScope);
  }

  const displayName = useMemo(() => {
    const value = profile?.display_name?.trim() || (typeof user?.user_metadata?.display_name === "string" ? user.user_metadata.display_name.trim() : "");
    return value || user?.email?.split("@")[0] || "Öğrenci";
  }, [user, profile]);

  if (!currentProfile) return <main className="shell-skeleton" aria-label="Yükleniyor"><div /><span /><span /><span /></main>;

  if (!profileId || !userId) return <main className="profile-required"><img className="profile-required-brand" src="/brand/kpss-kocum-icon.png" width={512} height={512} alt="KPSS Koçum" /><h1>Çalışma profili gerekli.</h1><p>Derslerini, haftalık zamanını ve kaynaklarını tanımla.</p><Link className="primary-action" to="/onboarding">Kurulumu Başlat</Link></main>;

  return <ProductReadScope.Provider value={productScope}><WeeklyStudyScope.Provider value={weeklyStore}><div onPointerOverCapture={onNavigationIntent} onFocusCapture={onNavigationIntent} className={`product-shell product-v5 ${today ? "today-v5" : ""} ${acceptedToday ? "today-v5--accepted v5-frosted-preview v5-theme-warm v5-type-geist v5-mobile-dedicated v5-mobile-live" : ""} ${motionOff ? "today-motion-off" : ""}`}>
    {!focus && (acceptedToday ? <div className="v5-atmosphere-pending" aria-hidden="true" /> : <ApplicationAtmosphere />)}
    <a className="product-skip" href="#product-main">İçeriğe geç</a>
    {!focus && <TopNavigation displayName={displayName} email={user?.email} coachBelow={today} action={today ? <CoachCta open={coachContext !== null} onCoach={() => setCoachContext("general")} /> : undefined} onCoach={() => setCoachContext("general")} onSignOut={signOut} />}
    <main id="product-main" tabIndex={-1} className={`route-stage ${focus ? "is-focus-route" : ""}`}>
      <StudyTodayPanel key={`${userId}:${profileId}`} ownerId={userId} profileId={profileId} focus={focus} visible={studyRoute} acceptedToday={acceptedToday} displayName={displayName} motionOff={motionOff} onToggleMotion={toggleMotion} onCoach={setCoachContext} onFocusLockChange={updateFocusLock} />
      {!studyRoute && <Suspense fallback={<div className="route-fallback" role="status" aria-label="Sayfa yükleniyor"><span /><span /><div /></div>}><PageTransition key={profileId}><Outlet /></PageTransition></Suspense>}
    </main>
    {!focus && <BottomNavigation hidden={coachContext !== null} />}
    <CoachDrawer open={coachContext !== null} entryContext={coachContext ?? "general"} onClose={() => setCoachContext(null)} />
  </div></WeeklyStudyScope.Provider></ProductReadScope.Provider>;
}
