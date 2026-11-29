import { FocusTimer } from "./motion/FocusTimer";
import { SessionStatusBadge } from "./motion/SessionStatusBadge";
import "./motion/focus-final.css";
import "./today/release-start-action.css";
import { useReorderMotion } from "./motion/useReorderMotion";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import "./today/compact-today-header.css";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useRoadmap } from "../hooks/useRoadmap";
import { PlanSetupNotice } from "./PlanSetupNotice";
import { AppApiError, FRIENDLY_API_ERRORS, callAppApi } from "../lib/app-api";
import { mergeMovableTaskOrder, moveTaskId } from "../lib/today-task-order";
import { resolveTodayFocus } from "../lib/today-focus";
import { activeStudyElapsedMinutes, activeStudyElapsedSeconds } from "../lib/study-session-timer";
import { taskName, WORK_MODE_LABELS, type RoadmapTask } from "../lib/roadmap";
import type { CoachDrawerEntryContext } from "./CoachDrawer";
import { QuickAddTaskDrawer } from "./QuickAddTaskDrawer";
import { TaskActionPreviewDrawer } from "./TaskActionPreviewDrawer";
import type { TaskActionPreviewAction } from "../lib/task-action-preview-ui";
import { Icon } from "./Icon";
import type { PhysicalFinishCapture } from "../lib/physical-study-finish";
import { FocusFinishDialog, type FocusFinishDraft } from "./FocusFinishDialog";
import { PhysicalStudyFinishDialog } from "./PhysicalStudyFinishDialog";
import { SessionDurationReviewDialog } from "./SessionDurationReviewDialog";
import { ProactiveCoachSurface } from "./ProactiveCoachSurface";
import { TaskMaterialActions, TaskMaterialSummary } from "./TaskMaterialSummary";
import { useTaskMaterialDrawer } from "../hooks/useTaskMaterialDrawer";
import { StudyMaterialWorkspace } from "./StudyMaterialWorkspace";
import { focusVideoReportTarget } from "../lib/video-self-report";
import { taskMaterialResourceId } from "../lib/today-material-actions";
import { initialDateLabel } from "../lib/initial-manual-plan";
import { TodayInsights, TodaySummary } from "./today/TodaySummary";
import { TodayMobileHeader, TodayWeekStreak, useTodayPhone } from "./today/TodayHeader";
import { TodayStudyDetails } from "./today/TodayStudyDetails";
import { todayTaskStatus, todayTaskTarget } from "../lib/today-task-list";
import { ExamCountdown } from "./today/ExamCountdown";
import "./today/today-typography.css";
import "../pages/first-plan.css";

interface ActiveSession {
  id: string;
  user_id: string;
  exam_profile_id: string;
  task_id: string | null;
  started_at: string;
  tasks: { title: string } | null;
  lifecycle?: "legacy" | "physical_v1";
  physicalCapture?: PhysicalFinishCapture | null;
}
interface ActiveBreak { id: string; session_id: string; started_at: string; ended_at: string | null }
interface ActiveSessionResponse {
  session: ActiveSession | null;
  break?: ActiveBreak | null;
  paused?: boolean;
  closedBreakSeconds?: number;
}
type StartSessionResponse = ActiveSessionResponse & {
  lifecycle?: ActiveSession["lifecycle"];
  physicalCapture?: PhysicalFinishCapture | null;
  idempotent?: boolean;
};
interface ManualTodayResponse {
  supported: boolean;
  tasks: RoadmapTask[];
  summary: Summary;
  upcomingStartDate: string | null;
  upcomingTasks?: RoadmapTask[];
  upcomingWeekStartDate?: string | null;
}
interface Recommendation { task: RoadmapTask; reason: string; remainingMinutes: number }
interface DailyPlanSummary {
  date?: string;
  tasks: Array<{ id: string; minutes: number }>;
  completedTaskIds: string[];
  deferredTaskCount: number;
  deferredMinutes: number;
  capacityMinutes: number;
  remainingCapacityMinutes: number;
  totalMinutes: number;
  totalCommittedMinutes: number;
}
interface Summary { todayStudyMinutes: number; weekStudyMinutes: number; dailyPlan: DailyPlanSummary }

const EMPTY_DAILY_PLAN: DailyPlanSummary = {
  tasks: [], completedTaskIds: [], deferredTaskCount: 0, deferredMinutes: 0,
  capacityMinutes: 0, remainingCapacityMinutes: 0, totalMinutes: 0, totalCommittedMinutes: 0,
};

const REASON_LABELS: Record<string, string> = {
  overdue_important: "Önceliği yükselen bu görevle devam et.",
  continue_partial: "Yarım kalan çalışmaya devam etmek şu an en mantıklı adım.",
  continue_in_progress: "Başladığın çalışmaya devam et.",
  due_revision: "Bu konunun tekrar zamanı geldi.",
  critical_revision: "Geciken tekrarı bugün tamamla.",
  weak_topic: "Bu konu biraz daha çalışma istiyor.",
  important_topic: "Bu görev haftanın öncelikleri arasında.",
  fits_available_window: "Bugünkü zamanına en iyi uyan görev bu.",
  daily_plan_fallback: "Bugünün planındaki sıradaki görev. Çalışmaya devam edebilirsin.",
  default: "Sıradaki çalışma görevin.",
};

export function StudyTodayPanel({ ownerId, profileId, focus = false, visible = true, acceptedToday = false, displayName = "Öğrenci", motionOff = false, onToggleMotion, onCoach, headerAction, onFocusLockChange }: { ownerId?: string; profileId?: string; focus?: boolean; visible?: boolean; acceptedToday?: boolean; displayName?: string; motionOff?: boolean; onToggleMotion?: () => void; onCoach: (context: CoachDrawerEntryContext) => void; headerAction?: ReactNode; onFocusLockChange?: (locked: boolean) => void }) {
  const liveTodayPhone = useTodayPhone(acceptedToday && visible && !focus);
  const location = useLocation();
  const navigate = useNavigate();
  const countdownSeen = useRef(new Set<string>());
  const [visited, setVisited] = useState(visible);
  const [preferredTaskId, setPreferredTaskId] = useState<string | null>(null);
  const requestedId = new URLSearchParams(location.search).get("task");
  useEffect(() => { if (visible) setVisited(true); if (requestedId) setPreferredTaskId(requestedId); }, [visible, requestedId]);
  const { data: roadmap, error: roadmapError, loading: roadmapLoading } = useRoadmap({ enabled: visible && !focus });
  const [tasks, setTasks] = useState<RoadmapTask[]>([]);
  const [active, setActive] = useState<ActiveSession | null>(null);
  const [activeBreak, setActiveBreak] = useState<ActiveBreak | null>(null);
  const [paused, setPaused] = useState(false);
  const [closedBreakSeconds, setClosedBreakSeconds] = useState(0);
  const [recommendation, setRecommendation] = useState<Recommendation | null>(null);
  const [summary, setSummary] = useState<Summary>({ todayStudyMinutes: 0, weekStudyMinutes: 0, dailyPlan: EMPTY_DAILY_PLAN });
  const [loading, setLoading] = useState(true);
  const [initialPlan, setInitialPlan] = useState(false);
  const [upcomingTasks, setUpcomingTasks] = useState<RoadmapTask[]>([]);
  const [upcomingWeek, setUpcomingWeek] = useState<string | null>(null);
  const [upcomingDate, setUpcomingDate] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [manualContinuationOrder, setManualContinuationOrder] = useState<string[]>([]);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [orderSaving, setOrderSaving] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [openTaskMenuId, setOpenTaskMenuId] = useState<string | null>(null);
  const taskMenuTrigger = useRef<HTMLButtonElement | null>(null);
  const [taskActionRequest, setTaskActionRequest] = useState<{
    task: RoadmapTask;
    action: TaskActionPreviewAction;
  } | null>(null);
  const [finishDraft, setFinishDraft] = useState<FocusFinishDraft | null>(null);
  const [todayPhysicalFinishOpen, setTodayPhysicalFinishOpen] = useState(false);
  const [todayDurationReview, setTodayDurationReview] = useState<{ sessionId: string; completedThroughPage?: number } | null>(null);
  const [completionNotice, setCompletionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pageDraft, setPageDraft] = useState("");
  const loadRevision = useRef(0);
  const actionPending = useRef(false);
  const mounted = useRef(false);
  const visitedRoute = useRef(false);

  const applyActive = useCallback((result: ActiveSessionResponse) => {
    setActive(result.session);
    setActiveBreak(result.break ?? null);
    setPaused(Boolean(result.paused));
    setClosedBreakSeconds(Math.max(0, Number(result.closedBreakSeconds ?? 0)));
  }, []);

  const load = useCallback(async (includeToday = true) => {
    const revision = ++loadRevision.current;
    const scope = ownerId === undefined ? undefined : { expectedUserId: ownerId };
    const readActive = () => callAppApi<ActiveSessionResponse>("/study-sessions/active", scope);
    try {
      if (!includeToday) {
        const result = await readActive();
        if (revision === loadRevision.current) applyActive(result);
        return;
      }
      const initialRead = callAppApi<ManualTodayResponse>("/initial-plan/today", scope).catch((caught) => {
        // Optional capability on older backends; existing pilot reads remain available.
        if (caught instanceof AppApiError && ["NOT_FOUND", "INITIAL_PLAN_UNAVAILABLE"].includes(caught.code)) return null;
        if (!(caught instanceof AppApiError)) return null;
        throw caught;
      });
      const todayRead = initialRead.then(async initial => {
        const [planResult, summaryResult] = initial?.supported ? [initial, initial.summary] : await Promise.all([
          callAppApi<{ tasks: RoadmapTask[] }>("/weekly-plan/current", scope),
          callAppApi<Summary>("/execution/summary", scope),
        ]);
        return { initial, planResult, summaryResult };
      });
      const [{ initial, planResult, summaryResult }, activeResult] = await Promise.all([todayRead, readActive()]);
      if (revision !== loadRevision.current) return;
      setTasks((planResult.tasks ?? []).filter((task) => task.status !== "cancelled"));
      setInitialPlan(Boolean(initial?.supported));
      setUpcomingDate(initial?.supported ? initial.upcomingStartDate : null);
      setUpcomingTasks(initial?.supported ? initial.upcomingTasks ?? initial.tasks : []);
      setUpcomingWeek(initial?.supported ? initial.upcomingWeekStartDate ?? null : null);
      applyActive(activeResult);
      setSummary({ ...summaryResult, dailyPlan: summaryResult.dailyPlan ?? EMPTY_DAILY_PLAN });
      if (!activeResult.session && !initial?.supported) {
        try {
          const next = await callAppApi<Recommendation>("/tasks/next", scope);
          if (revision === loadRevision.current) setRecommendation(next);
        } catch { if (revision === loadRevision.current) setRecommendation(null); }
      } else setRecommendation(null);
      if (revision === loadRevision.current) setError(false);
    } catch (caught) {
      console.error("TODAY_LOAD_FAILED", caught);
      if (includeToday && revision === loadRevision.current) setError(true);
    } finally { if (includeToday && revision === loadRevision.current) setLoading(false); }
  }, [ownerId, applyActive]);
  const { openTaskMaterial, materialDrawer } = useTaskMaterialDrawer(() => void load());

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; loadRevision.current++; };
  }, []);
  useEffect(() => {
    if (visible || !visitedRoute.current) void load(visible);
    visitedRoute.current = true;
    const refresh = () => { if (!actionPending.current) void load(visible); };
    window.addEventListener("kpss:execution-changed", refresh);
    return () => window.removeEventListener("kpss:execution-changed", refresh);
  }, [load, visible]);
  useEffect(() => { setPageDraft(active?.physicalCapture ? String(active.physicalCapture.startPageBoundary) : ""); }, [active?.id]);
  useEffect(() => {
    if (visible) return;
    setQuickAddOpen(false); setTodayPhysicalFinishOpen(false); setTaskActionRequest(null); setOpenTaskMenuId(null);
  }, [visible]);
  useEffect(() => {
    if (!openTaskMenuId) return;
    taskMenuTrigger.current?.parentElement?.querySelector<HTMLButtonElement>('[role="menu"] button:not(:disabled)')?.focus();
    const outside = (event: Event) => {
      if (!(event.target instanceof Element) || !event.target.closest(".task-action-menu")) setOpenTaskMenuId(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault(); setOpenTaskMenuId(null); taskMenuTrigger.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("focusin", outside); document.removeEventListener("keydown", escape); };
  }, [openTaskMenuId]);
  useEffect(() => {
    if (!active) { setElapsed(0); return; }
    const tick = () => setElapsed(activeStudyElapsedMinutes({
      startedAt: active.started_at,
      nowMs: Date.now(),
      closedBreakSeconds,
      openBreakStartedAt: activeBreak?.started_at ?? null,
    }));
    tick();
    if (paused) return;
    const timer = window.setInterval(tick, 30_000);
    return () => window.clearInterval(timer);
  }, [active, activeBreak?.started_at, closedBreakSeconds, paused]);

  async function act<T>(action: () => Promise<T>, update: (result: T) => void | Promise<void> = () => load()): Promise<T | null> {
    if (actionPending.current) return null;
    actionPending.current = true;
    setBusy(true);
    setActionError(null);
    try {
      const result = await action();
      if (!mounted.current) return null;
      await update(result);
      if (!mounted.current) return null;
      window.dispatchEvent(new Event("kpss:execution-changed"));
      return result;
    } catch (caught) {
      console.error("STUDY_ACTION_FAILED", caught);
      setActionError(caught instanceof AppApiError ? FRIENDLY_API_ERRORS[caught.code] ?? "Çalışma kaydedilemedi. Verileri yenileyip tekrar dene." : "İşlem tamamlanamadı. Tekrar dene.");
      return null;
    } finally { actionPending.current = false; setBusy(false); }
  }

  async function startStudy(taskId: string) {
    if (actionPending.current) return;
    setCompletionNotice(null);
    const scope = ownerId === undefined ? {} : { expectedUserId: ownerId };
    const matchesTask = (session: ActiveSession | null) => Boolean(session?.id && session.task_id === taskId
      && (!ownerId || session.user_id === ownerId) && (!profileId || session.exam_profile_id === profileId)
      && Number.isFinite(Date.parse(session.started_at)));
    const result = await act(() => callAppApi<StartSessionResponse>("/study-sessions/start", {
      ...scope, method: "POST", body: { taskId, entrySource: "web" },
    }), async receipt => {
      // Existing physical-session replays can already have breaks. Fetch just that session in this case.
      const normalized = receipt.idempotent || !matchesTask(receipt.session)
        ? await callAppApi<ActiveSessionResponse>("/study-sessions/active", scope) : receipt;
      if (!normalized.session || !matchesTask(normalized.session)) throw new Error("SESSION_START_UNVERIFIED");
      if (!mounted.current) return;
      loadRevision.current++;
      applyActive({ ...normalized, session: {
        ...normalized.session, lifecycle: normalized.session.lifecycle ?? (normalized === receipt ? receipt.lifecycle : undefined),
        physicalCapture: normalized.session.physicalCapture ?? (normalized === receipt ? receipt.physicalCapture : undefined),
      } });
    });
    if (result !== null && !focus) {
      onFocusLockChange?.(true);
      navigate("/session");
    }
  }

  useLayoutEffect(() => {
    if (focus && visible && !loading && !error) onFocusLockChange?.(Boolean(active || finishDraft));
  }, [active, error, finishDraft, focus, loading, onFocusLockChange, visible]);

  useEffect(() => {
    if (focus && visible && !loading && !error && !active && !finishDraft && !requestedId && !actionPending.current) {
      navigate("/", { replace: true });
    }
  }, [active, error, finishDraft, focus, loading, navigate, requestedId, visible]);

  const dailyMinutes = useMemo(() => new Map(summary.dailyPlan.tasks.map((task) => [task.id, task.minutes])), [summary.dailyPlan.tasks]);
  const dailyTaskIds = useMemo(() => new Set([...dailyMinutes.keys(), ...summary.dailyPlan.completedTaskIds]), [dailyMinutes, summary.dailyPlan.completedTaskIds]);
  const todayTasks = useMemo(() => tasks.filter((task) => dailyTaskIds.has(task.id)), [dailyTaskIds, tasks]);
  const resolvedFocus = resolveTodayFocus({
    recommendation,
    todayTasks,
    materialTasks: tasks,
    dailyMinutes,
    hasActiveSession: Boolean(active),
  });
  const requestedTask = !active ? todayTasks.find((task) => task.id === (requestedId ?? preferredTaskId) && task.status !== "completed" && (dailyMinutes.get(task.id) ?? 0) > 0) : null;
  const focusTask = requestedTask ?? resolvedFocus?.task;
  const activeTask = active?.task_id
    ? tasks.find((task) => task.id === active.task_id) ?? null
    : null;

  async function finishOnToday(completedThroughPage?: number) {
    if (!active || actionPending.current) return false;
    const sessionId = active.id;
    setCompletionNotice(null);
    const result = await act(() => callAppApi<{ outcome?: string }>(`/study-sessions/${sessionId}/finish`, {
      method: "POST", ...(completedThroughPage === undefined ? {} : { body: { completedThroughPage } }),
    }).catch(caught => {
      if (caught instanceof AppApiError && caught.code === "SESSION_DURATION_CONFIRMATION_REQUIRED") {
        setTodayPhysicalFinishOpen(false);
        setTodayDurationReview({ sessionId, completedThroughPage });
      }
      throw caught;
    }));
    if (!result) return false;
    setTodayPhysicalFinishOpen(false);
    setCompletionNotice(result.outcome === "completed_with_evidence"
      ? "Çalışma ve sayfa ilerlemesi kaydedildi."
      : result.outcome === "completed_without_evidence"
        ? "Çalışma süresi kaydedildi. Yeni sayfa ilerlemesi olmadığı için hız kanıtı oluşmadı."
        : "Çalışma kaydedildi.");
    return true;
  }

  async function openFinish() {
    if (!active || finishDraft || actionPending.current) return;
    const capture = active.lifecycle === "physical_v1" ? active.physicalCapture ?? undefined : undefined;
    if (!focus && !capture) { await finishOnToday(); return; }
    const openedAt = Date.now();
    let openBreakStartedAt = activeBreak?.started_at;
    if (!paused) {
      const result = await act(() => callAppApi<{ break?: ActiveBreak }>(`/study-sessions/${active.id}/pause`, {
        method: "POST", expectedUserId: active.user_id,
      }));
      if (!result) return;
      openBreakStartedAt = result.break?.started_at;
    }
    if (!focus) { setTodayPhysicalFinishOpen(true); return; }
    const video = !capture ? focusVideoReportTarget(activeTask) : null;
    const bookResourceId = activeTask && !capture && !video && activeTask.resources?.resource_type !== "video_course"
      ? taskMaterialResourceId(activeTask) ?? undefined : undefined;
    setCompletionNotice(null);
    setFinishDraft({
      scope: { sessionId: active.id, userId: active.user_id, profileId: active.exam_profile_id },
      lesson: activeTask?.subjects?.name ?? active.tasks?.title?.split(" · ")[0] ?? "Çalışma",
      topic: activeTask ? taskName(activeTask) : active.tasks?.title ? taskName({ title: active.tasks.title }) : undefined,
      seconds: activeStudyElapsedSeconds({ startedAt: active.started_at,
        nowMs: paused ? openedAt : openBreakStartedAt ? Date.parse(openBreakStartedAt) : openedAt,
        closedBreakSeconds, openBreakStartedAt: paused ? openBreakStartedAt : undefined }),
      taskId: active.task_id ?? undefined,
      requiresMaterialEvidence: Boolean(capture || activeTask?.material_scope?.kind === "page_range" || activeTask?.material_scope?.kind === "full_video"),
      capture, page: pageDraft, video, bookResourceId,
      resumeOnCancel: !paused,
    });
  }

  async function closeFinish(draft: FocusFinishDraft) {
    if (draft.resumeOnCancel) {
      const resumed = await act(() => callAppApi(`/study-sessions/${draft.scope.sessionId}/resume`, {
        method: "POST", expectedUserId: draft.scope.userId,
      }));
      if (!resumed) throw new Error("FOCUS_RESUME_FAILED");
    }
    setFinishDraft(null);
  }

  function finishSaved(notice: string) {
    setCompletionNotice(notice);
    setFinishDraft(null);
    setActive(null);
    setPreferredTaskId(null);
    setActionError(null);
    onFocusLockChange?.(false);
    navigate("/", { replace: true });
    window.dispatchEvent(new Event("kpss:execution-changed"));
  }
  const baseContinuationTasks = useMemo(
    () => todayTasks.filter((task) => task.id !== focusTask?.id && task.id !== active?.task_id),
    [active?.task_id, focusTask?.id, todayTasks],
  );
  const continuationTasks = useMemo(() => {
    const baseIds = baseContinuationTasks.map((task) => task.id);
    if (manualContinuationOrder.length !== baseIds.length) return baseContinuationTasks;
    const baseSet = new Set(baseIds);
    if (!manualContinuationOrder.every((id) => baseSet.has(id))) return baseContinuationTasks;
    const taskById = new Map(baseContinuationTasks.map((task) => [task.id, task] as const));
    return manualContinuationOrder.map((id) => taskById.get(id)!).filter(Boolean);
  }, [baseContinuationTasks, manualContinuationOrder]);
  const allDayTasks = useMemo(
    () => tasks.filter((task) => task.planned_date === summary.dailyPlan.date),
    [summary.dailyPlan.date, tasks],
  );

  useEffect(() => {
    setManualContinuationOrder((current) => {
      if (current.length === 0) return current;
      const baseIds = baseContinuationTasks.map((task) => task.id);
      const baseSet = new Set(baseIds);
      const stillValid = current.length === baseIds.length && current.every((id) => baseSet.has(id));
      return stillValid ? current : [];
    });
  }, [baseContinuationTasks]);

  const persistContinuationOrder = async (nextIds: string[], previousIds: string[]) => {
    if (!summary.dailyPlan.date || allDayTasks.length === 0) {
      setOrderError("Bugünün görev sırası henüz hazır değil.");
      return;
    }

    const movableIds = baseContinuationTasks.map((task) => task.id);
    const fullTaskIds = mergeMovableTaskOrder(
      allDayTasks.map((task) => task.id),
      movableIds,
      nextIds,
    );

    setManualContinuationOrder(nextIds);
    setOrderSaving(true);
    setOrderError(null);
    try {
      await callAppApi("/tasks/daily-order", {
        method: "PUT",
        body: { date: summary.dailyPlan.date, taskIds: fullTaskIds },
      });
    } catch {
      setManualContinuationOrder(previousIds);
      setOrderError("Görev sırası kaydedilemedi. Tekrar deneyin.");
    } finally {
      setOrderSaving(false);
      setDraggedTaskId(null);
    }
  };

  const moveContinuationTask = (taskId: string, targetIndex: number) => {
    if (orderSaving) return;
    const previousIds = continuationTasks.map((task) => task.id);
    const nextIds = moveTaskId(previousIds, taskId, targetIndex);
    if (nextIds.every((id, index) => id === previousIds[index])) return;
    void persistContinuationOrder(nextIds, previousIds);
  };

  const previewTaskAction = (task: RoadmapTask, action: TaskActionPreviewAction) => {
    setOpenTaskMenuId(null);
    setTaskActionRequest({ task, action });
  };
  const openTaskMaterialFromToday = (task: RoadmapTask, requestedTab?: "page" | "video") => {
    setOpenTaskMenuId(null);
    openTaskMaterial(task, requestedTab);
  };
  const rowsRef = useRef<HTMLDivElement>(null);
  useReorderMotion(rowsRef, continuationTasks.map(task => task.id).join(","), motionOff);
  const todayPlanned = summary.dailyPlan.totalCommittedMinutes;
  const todayCompletedTaskCount = summary.dailyPlan.completedTaskIds.length;
  const todayTaskCount = dailyTaskIds.size;
  const activePlanned = active?.task_id ? dailyMinutes.get(active.task_id) ?? 0 : 0;
  const dateParts = new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", weekday: "long", day: "numeric", month: "long" }).formatToParts(new Date());
  const formattedDate = new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", weekday: "long", day: "numeric", month: "long" }).format(new Date());

  const workTask = active ? activeTask : focusTask;
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Istanbul", hour: "numeric", hourCycle: "h23" }).format(new Date()));
  const greeting = hour < 12 ? "Günaydın" : hour < 18 ? "İyi günler" : "İyi akşamlar";

  return <>{!focus && active && <Link className="product-session-return" to="/session"><Icon name="timer" /><span>{active.tasks?.title ? taskName({ title: active.tasks.title }) : "Aktif çalışma"} · {elapsed} dk · {paused ? "Moladasın" : "Çalışıyorsun"}</span><strong>Çalışmaya dön →</strong></Link>}<section hidden={!visible} className={`today-page page-frame ${focus ? "study-focus-page" : ""}`}>
    {focus ? <h1 className="sr-only">Çalışma oturumu</h1> : liveTodayPhone ? <TodayMobileHeader date={formattedDate} minutes={loading || error ? null : summary.todayStudyMinutes}
      countdown={{ strategy: roadmapError || roadmapLoading ? undefined : roadmap?.strategy, visible, reduced: motionOff, seen: countdownSeen }}
      onCoach={() => onCoach("general")} /> : <header className="page-header today-page-header">
      <div><h1>{greeting}, <em>{displayName.split(/\s+/)[0]}</em></h1>{acceptedToday && visible && <TodayWeekStreak reduced={motionOff} />}</div>
      {headerAction}
      <div className="today-header-side"><p className="v5-date" aria-label={formattedDate}>{dateParts.map((part, index) => part.type === "weekday" ? <em key={index}>{part.value}</em> : <span key={index}>{part.value}</span>)}</p><ExamCountdown strategy={roadmapError || roadmapLoading ? undefined : roadmap?.strategy} visible={visible} reduced={motionOff} seen={countdownSeen} /><button className="today-quick-add-trigger" type="button" aria-label="Görev Ekle" onClick={() => setQuickAddOpen(true)}><span aria-hidden="true">＋</span><strong>Görev Ekle</strong></button><button className="today-coach-trigger" type="button" aria-label="Koça Sor" onClick={() => onCoach("general")}><Icon name="user" /><span>Koça Sor</span></button></div>
    </header>}

    {!focus && !initialPlan && (roadmap?.configured ? <PlanSetupNotice roadmap={roadmap} /> : roadmap && <div className="plain-empty"><strong>İlk haftan için çalışmalarını seç.</strong><p>Tercihlerin kayıtlı. Planını inceleyip açıkça oluşturabilirsin.</p><Link className="primary-action" to="/first-plan">İlk haftanı planla</Link></div>)}
    {!focus && initialPlan && upcomingDate && <article className="first-plan-upcoming" role="status"><h2>Planındaki sıradaki gün: {initialDateLabel(upcomingDate)}</h2><p>Bu çalışma günü geldiğinde Bugün’de başlayabilirsin.</p><ul>{upcomingTasks.filter(task => task.planned_date === upcomingDate && !["cancelled", "missed", "completed"].includes(task.status)).map(task => <li key={task.id} data-task-id={task.id}><strong>{task.subjects?.name} · {task.resources?.name}</strong><span>{WORK_MODE_LABELS[task.work_mode ?? "other"]} · {task.estimated_minutes} dk</span></li>)}</ul><Link to={upcomingWeek ? `/week?weekStart=${upcomingWeek}` : "/week"}>Planını aç</Link></article>}
    {error && <div className="inline-state error" role="alert"><span>Veriler yüklenemedi.</span><button type="button" onClick={() => void load()}>Tekrar Dene</button></div>}
    {!focus && completionNotice && <div className="inline-state focus-finish-notice" role="status"><SessionStatusBadge state="saved" /><span>{completionNotice}</span><button type="button" aria-label="Başarı bildirimini kapat" onClick={() => setCompletionNotice(null)}><Icon name="close" /></button></div>}
    {actionError && <div className="inline-state error" role="alert">{actionError}<button type="button" onClick={() => { setActionError(null); void load(); }}>Yenile</button></div>}
    {requestedId && active && active.task_id !== requestedId && <div className="inline-state" role="status">Önce açık çalışmanı bitir. Seçtiğin görev daha sonra başlatılabilir.</div>}
    {requestedId && !active && !loading && !error && !requestedTask && <div className="inline-state" role="status">Seçtiğin görev bugünün çalışmaya uygun planında değil. <Link to="/week">Haftam’da incele</Link></div>}

    <div className={focus ? "study-workspace-frame" : "today-v42-overview"}>
    <div className="v5-workspace-shell"><article className={`focus-now-card production-workspace ${active ? "is-running" : "is-ready"} ${paused ? "is-paused" : ""}`}>
      <div className="v5-glass-layer" aria-hidden="true" />
      {loading ? <div className="page-skeleton focus-skeleton"><span /><span /><span /></div> : error && !active ? <div className="focus-state focus-empty"><span className="focus-label">Bugün</span><h2>Çalışmalar yüklenemedi.</h2><p>Kayıtlı görevlerin korunuyor. Yeniden yüklemeyi deneyebilirsin.</p></div> : active ? <div className="focus-state" key="active">
        {focus && <div className="workspace-card-top"><span className="focus-label">Şimdi</span></div>}
        <div className="focus-status"><i />{paused ? "Moladasın" : "Çalışıyorsun"}</div>
        <div className="focus-main"><span>{active.tasks?.title?.split(" · ")[0] ?? "Çalışma"}</span><h2>{active.tasks?.title ? taskName({ title: active.tasks.title }) : "Aktif çalışma"}</h2></div>
        {focus ? <FocusTimer elapsed={elapsed} target={activePlanned} paused={paused} clock={{ startedAt: active.started_at, closedBreakSeconds, openBreakStartedAt: activeBreak?.started_at }} /> : <div className="active-counters"><div><strong>{elapsed}</strong><span>dk sayaç</span></div>{activePlanned > 0 && <div><strong>{Math.max(0, activePlanned - elapsed)}</strong><span>dk kaldı</span></div>}</div>}
        {activeTask && (!focus || activeTask.material_scope?.kind !== "page_range") && <TaskMaterialSummary task={activeTask} />}
        <div className="focus-session-actions">
          <button
            className={`focus-action break ${paused ? "resume" : ""}`}
            type="button"
            disabled={busy}
            aria-label={paused ? "Çalışmaya devam et" : "Mola ver"}
            onClick={() => void act(() => callAppApi(`/study-sessions/${active.id}/${paused ? "resume" : "pause"}`, { method: "POST" }))}
          >
            {paused ? <Icon name="play" weight="fill" /> : focus
              ? <span className="focus-pause-icon" aria-hidden="true" />
              : <span className="pause-glyph" aria-hidden="true">Ⅱ</span>}
            {paused ? "Devam Et" : "Mola Ver"}
          </button>
          <button className="focus-action finish" type="button" disabled={busy || Boolean(finishDraft)} onClick={() => void openFinish()}><Icon name="stop" weight="fill" />Çalışmayı Bitir</button>
        </div>
        {paused && !focus && <p className="focus-break-note" role="status">Mola süresi çalışma sürene eklenmez.</p>}
      </div> : focusTask ? <div className="focus-state" key="ready">
        {focus && <div className="workspace-card-top"><span className="focus-label">Şimdi</span></div>}
        <div className="focus-main">{focus ? <><span>{focusTask.subjects?.name ?? focusTask.title.split(" · ")[0] ?? "Ders"}</span><h2>{taskName(focusTask)}</h2><div className="focus-resource"><p>{focusTask.resources?.name ?? focusTask.description ?? "Kaynak belirtilmedi"}</p></div></> : <dl className="v5-feature-details"><div><dt>Ders:</dt><dd><h2>{focusTask.subjects?.name ?? "Ders belirtilmedi"}</h2></dd></div><div><dt>Kaynak:</dt><dd>{(focusTask.resources?.name ?? "Kaynak belirtilmedi").replace(/\s+[—–-]\s+/gu, " ")}</dd></div><div><dt>Hedeflenen süre:</dt><dd>{requestedTask ? dailyMinutes.get(requestedTask.id) ?? 0 : resolvedFocus?.remainingMinutes ?? 0} dk</dd></div></dl>}</div>
        {(focus ? focusTask.material_scope?.kind !== "page_range" : focusTask.material_scope && focusTask.material_scope.kind !== "resource") && <TaskMaterialSummary task={focusTask} />}
        {focus && <div className="focus-facts"><span>{focusTask.work_mode ? WORK_MODE_LABELS[focusTask.work_mode] ?? "Çalışma" : "Çalışma"}</span><strong>{requestedTask ? dailyMinutes.get(requestedTask.id) ?? 0 : resolvedFocus?.remainingMinutes ?? 0} dk</strong></div>}
        {focus && <p className="focus-reason">{requestedTask ? "Seçtiğin çalışmadan devam et." : REASON_LABELS[resolvedFocus?.reason ?? "default"] ?? REASON_LABELS.default}</p>}
        <div className="today-start-wrap"><div className="today-start-button"><button className="focus-action v5-start-action" type="button" disabled={busy} aria-busy={busy} onClick={() => void startStudy(focusTask.id)}><Icon name="play" weight="fill" /><span>{busy ? "Başlatılıyor…" : "Çalışmaya Başla"}</span></button></div></div>
      </div> : <div className="focus-state focus-empty"><span className="focus-label">Şimdi</span><Icon name="check" size={32} /><h2>Sıradaki görev yok.</h2><p>{initialPlan ? upcomingDate ? "Sıradaki çalışmanın tarihi yukarıda. Bugün için başlatılacak görev yok." : "Bugün için başlatılacak başka görev yok. Kayıtlı planını açabilirsin." : "Haftalık plan oluşturulduğunda burada görünecek."}</p></div>}
      {!focus && !loading && !error && workTask && <TodayStudyDetails task={workTask} visual={acceptedToday ? "premium" : "current"} roadmap={roadmapError || roadmapLoading ? null : roadmap} manualPlan={initialPlan} today={summary.dailyPlan.date ?? ""} visible={visible} />}
      {workTask && (visited || visible) && <div className="study-session-materials" hidden={!focus}>
        <StudyMaterialWorkspace checkpointContext={focus ? "focus" : "today"} key={workTask.id} task={workTask} capture={active?.lifecycle === "physical_v1" ? active.physicalCapture ?? null : null} pageDraft={pageDraft} onPageDraft={setPageDraft} visible={visible && focus} />
      </div>}
    </article></div>

    </div>

    {!focus && visible && !loading && !error && !initialPlan && <ProactiveCoachSurface />}

    {focus && visible && finishDraft && <FocusFinishDialog key={finishDraft.scope.sessionId} draft={finishDraft}
      onCancel={() => closeFinish(finishDraft)} onSaved={finishSaved} />}
    {!focus && visible && <>
      <PhysicalStudyFinishDialog capture={todayPhysicalFinishOpen ? active?.physicalCapture ?? null : null}
        busy={busy} onCancel={() => setTodayPhysicalFinishOpen(false)} onFinish={finishOnToday} initialBoundary={pageDraft} />
      {todayDurationReview && <SessionDurationReviewDialog {...todayDurationReview} onClose={() => setTodayDurationReview(null)} onSaved={actual => {
        setTodayDurationReview(null);
        setActionError(null);
        setCompletionNotice(actual ? `${actual} dk çalışma kaydedildi.` : "Oturum süre eklenmeden kapatıldı.");
        window.dispatchEvent(new Event("kpss:execution-changed"));
      }} />}
    </>}

    {!focus && <section className="today-remaining" aria-labelledby="remaining-title">
      <div className="section-bar"><h2 id="remaining-title">Günlük çalışma akışın <small>({loading || error ? "—" : todayTaskCount})</small></h2><button className="today-add-task" type="button" onClick={() => setQuickAddOpen(true)}>＋ Görev Ekle</button></div>
      <div className="today-task-surface" role="list" aria-label="Bugünün görevleri" aria-busy={loading || orderSaving}>
      <div className="today-task-columns" aria-hidden="true"><span>#</span><span>Ders / görev</span><span>Kaynak</span><span>Hedef</span><span>Durum</span><span>İşlemler</span></div>
      {!loading && (!error || active) && workTask && <article className={`today-featured-row today-task-row ${active ? "is-active" : "is-selected"}`} role="listitem" data-task-id={workTask.id}>
        <div className="task-order-cell"><span className="today-pinned-number">1</span></div>
        <div className="task-title-cell"><strong>{workTask.subjects?.name ?? "Ders belirtilmedi"}</strong><span>{taskName(workTask)}</span></div>
        <div className="task-resource-cell"><strong>{workTask.resources?.name ?? "Kaynak belirtilmedi"}</strong></div>
        <div className="task-row-facts"><span className="task-target" aria-label="Hedeflenen süre">{todayTaskTarget(workTask, dailyMinutes) ?? "—"}<small> dk</small></span>
        <span className="task-state is-highlighted" data-task-status={workTask.status}>{active ? paused ? "Molada" : "Çalışıyor" : "Sıradaki"}</span></div>
        <div className="task-row-actions"><button className="task-resource-action" type="button" aria-label={`${workTask.resources?.name ?? taskName(workTask)} kaynak detayı`} title="Kaynak detayı" onClick={() => openTaskMaterialFromToday(workTask)}><Icon name="book" size={18} /><span className="task-action-caption">Kaynak</span></button>
          {active ? <Link className="task-start-action" to="/session">Devam Et<Icon name="arrow" size={14} /></Link> : <button className="task-start-action today-pinned-start" type="button" disabled={busy || orderSaving || (dailyMinutes.get(workTask.id) ?? 0) <= 0} onClick={() => void startStudy(workTask.id)}><Icon name="play" size={13} weight="fill" />Başla</button>}
          <span className="task-pinned-space" aria-hidden="true" />
        </div>
      </article>}
        {orderSaving && <div className="task-order-status" aria-live="polite">Sıra kaydediliyor…</div>}
        {orderError && <div className="task-order-error" role="alert">{orderError}</div>}
      {loading ? <div className="page-skeleton list-skeleton"><span /><span /><span /></div> : error ? <div className="plain-empty" role="status">Görevler yüklenemedi. Kayıtların korunuyor.</div> : continuationTasks.length ? <div ref={rowsRef} className="editorial-task-list" role="presentation">{continuationTasks.map((task, index) => {
        const completed = task.status === "completed";
        const taskLabel = `${task.resources?.name ?? taskName(task)}, ${index + (workTask ? 2 : 1)}. görev`;
        return <article
            className={`today-task-row ${completed ? "is-complete" : ""} ${draggedTaskId === task.id ? "is-dragging" : ""}`}
            role="listitem"
            data-task-id={task.id}
            data-motion-task={task.id}
            key={task.id}
            onDragStart={(event) => {
              if (orderSaving || !(event.target instanceof Element) || !event.target.closest(".task-drag-handle")) { event.preventDefault(); return; }
              setDraggedTaskId(task.id);
              event.dataTransfer.effectAllowed = "move";
              event.dataTransfer.setData("text/plain", task.id);
            }}
            onDragOver={(event) => {
              if (orderSaving) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
            }}
            onDrop={(event) => {
              event.preventDefault();
              const sourceId = draggedTaskId ?? event.dataTransfer.getData("text/plain");
              const targetIndex = continuationTasks.findIndex((item) => item.id === task.id);
              if (sourceId && targetIndex >= 0) moveContinuationTask(sourceId, targetIndex);
            }}
            onDragEnd={() => setDraggedTaskId(null)}
          >
        <div className="task-order-cell">
            <span className="task-drag-handle" draggable={!orderSaving} aria-hidden="true" title="Sürükleyerek sırala; klavyede üç nokta menüsünü kullan">⠿</span>
            <span className="task-number">{index + (workTask ? 2 : 1)}</span>
          </div>
        <div className="task-title-cell"><strong>{task.subjects?.name ?? "Ders belirtilmedi"}</strong><span>{taskName(task)}</span></div>
        <div className="task-resource-cell">{completed ? <strong>{task.resources?.name ?? "Kaynak belirtilmedi"}</strong> : <Link className="task-study-link" to={`/?task=${task.id}`}><strong>{task.resources?.name ?? "Kaynak belirtilmedi"}</strong></Link>}</div>
        <div className="task-row-facts"><span className="task-target" aria-label="Hedeflenen süre">{todayTaskTarget(task, dailyMinutes) ?? "—"}<small> dk</small></span>
        <span className={`task-state ${completed ? "is-done" : ""}`}>{completed && <Icon name="check" size={13} weight="bold" />}{todayTaskStatus(task.status)}</span></div>
        <div className="task-row-actions">
        <button className="task-resource-action" type="button" aria-label={`${taskLabel} kaynak detayı`} title="Kaynak detayı" onClick={() => openTaskMaterialFromToday(task)}><Icon name="book" size={18} /><span className="task-action-caption">Kaynak</span></button>
        {!completed ? <button className="today-task-start task-start-action" type="button" disabled={busy || orderSaving || Boolean(active) || (dailyMinutes.get(task.id) ?? 0) <= 0} aria-label={`${taskLabel} çalışmasına başla`} onClick={() => void startStudy(task.id)}><Icon name="play" size={13} weight="fill" />Başla</button> : <span className="task-pinned-space task-start-space" aria-hidden="true" />}
        <div className="task-action-menu" onPointerDown={(event) => event.stopPropagation()}>
          <button
            className="task-action-menu-trigger"
            type="button"
            draggable={false}
            aria-label={`${taskLabel} işlemleri`}
            aria-expanded={openTaskMenuId === task.id}
            onClick={(event) => { taskMenuTrigger.current = event.currentTarget; setOpenTaskMenuId((current) => current === task.id ? null : task.id); }}
          >
            ⋯
          </button>
          {openTaskMenuId === task.id && <div className="task-action-menu-popover" role="menu" onKeyDown={event => {
            if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
            event.preventDefault();
            const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
            const index = items.indexOf(document.activeElement as HTMLButtonElement);
            const target = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : (index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
            items[target]?.focus();
          }}>
            <div className="task-order-buttons" aria-label={`${taskLabel} sırasını değiştir`}>
              <button type="button" role="menuitem" disabled={orderSaving || index === 0} aria-label={`${taskLabel} yukarı taşı`} onClick={() => { moveContinuationTask(task.id, index - 1); setOpenTaskMenuId(null); taskMenuTrigger.current?.focus(); }}>↑ Yukarı taşı</button>
              <button type="button" role="menuitem" disabled={orderSaving || index === continuationTasks.length - 1} aria-label={`${taskLabel} aşağı taşı`} onClick={() => { moveContinuationTask(task.id, index + 1); setOpenTaskMenuId(null); taskMenuTrigger.current?.focus(); }}>↓ Aşağı taşı</button>
            </div>
            <button type="button" role="menuitem" onClick={() => previewTaskAction(task, "DEFER")}>
              <strong>Ertelemeyi önizle</strong><span>İlk uygun güne taşıma önizlemesi</span>
            </button>
            <button type="button" role="menuitem" onClick={() => previewTaskAction(task, "REMOVE_TODAY")}>
              <strong>Çıkarmayı önizle</strong><span>Backlog değişikliğini önizle</span>
            </button>
            <button type="button" role="menuitem" onClick={() => previewTaskAction(task, "DURATION_DETAILS")}>
              <strong>Süre detayları</strong><span>Planlanan, tamamlanan ve kalan süre</span>
            </button>            <div className="task-material-menu-divider" aria-hidden="true" />
            <TaskMaterialSummary task={task} compact />
            {initialPlan ? <button type="button" onClick={() => openTaskMaterialFromToday(task)}>Kaynağı aç</button> : <TaskMaterialActions task={task} onOpen={openTaskMaterialFromToday} compact />}
          </div>}
        </div>
        </div>
      </article>})}</div> : !workTask && <div className="plain-empty">Bugün için görev yok. Kayıtlı haftanı inceleyebilir veya görev ekleyebilirsin.</div>}
      </div>
      <p className="today-order-note">Sıradaki ve aktif çalışma sabit kalır. Diğer görevleri sürükleyerek veya üç nokta menüsünden sıralayabilirsin.</p>
    </section>}
    {!focus && visible && <TodaySummary completed={todayCompletedTaskCount} count={todayTaskCount} planned={todayPlanned} studied={summary.todayStudyMinutes} capacity={summary.dailyPlan.capacityMinutes} known={!loading && !error} />}
    {!focus && visible && <TodayInsights onCoach={() => onCoach("general")} />}
    {!focus && initialPlan && <div className="first-plan-links"><Link to="/week">Kayıtlı haftanı aç</Link><Link to="/first-plan?mode=weekly">Gelecek haftanı planla</Link></div>}
    {!focus && onToggleMotion && <button className="today-motion-toggle" type="button" aria-pressed={motionOff} onClick={onToggleMotion}>{motionOff ? "Hareketi aç" : "Hareketi kapat"}</button>}

          <TaskActionPreviewDrawer
        request={taskActionRequest}
        onClose={() => setTaskActionRequest(null)}
      />
      {materialDrawer}
      <QuickAddTaskDrawer open={quickAddOpen} onClose={() => setQuickAddOpen(false)} onApplied={() => void load()} />
  </section></>;
}
