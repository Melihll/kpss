import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AppApiError, callAppApi, FRIENDLY_API_ERRORS } from "../lib/app-api";
import type { RoadmapTask } from "../lib/roadmap";
import { resolveTodayFocus } from "../lib/today-focus";

interface SessionRead {
  session: { id: string; task_id: string; tasks?: { title: string } | null } | null;
}
interface TodayRead {
  supported: boolean;
  tasks: RoadmapTask[];
  summary: { dailyPlan: { date: string; tasks: Array<{ id: string; minutes: number }> } };
}

export function useWeekStudyAction(enabled: boolean) {
  const navigate = useNavigate();
  const [state, setState] = useState<{ session: SessionRead["session"]; next: RoadmapTask | null; ready: boolean }>({ session: null, next: null, ready: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef(false);
  const generation = useRef(0);

  const load = useCallback(async () => {
    if (!enabled) return;
    const request = ++generation.current;
    try {
      const [active, today] = await Promise.all([
        callAppApi<SessionRead>("/study-sessions/active", { method: "GET" }),
        callAppApi<TodayRead>("/initial-plan/today", { method: "GET" }),
      ]);
      const daily = today.summary?.dailyPlan?.tasks ?? [];
      const ordered = daily.flatMap(entry => today.tasks.filter(task => task.id === entry.id));
      const focus = today.supported ? resolveTodayFocus({
        recommendation: null, todayTasks: ordered.filter(task => !["completed", "cancelled", "missed", "blocked"].includes(task.status)),
        dailyMinutes: new Map(daily.map(entry => [entry.id, entry.minutes])), hasActiveSession: Boolean(active.session),
      }) : null;
      if (request === generation.current) {
        setState({ session: active.session, next: focus?.task ?? null, ready: true });
        setError(null);
      }
    } catch {
      if (request === generation.current) {
        setState({ session: null, next: null, ready: false });
        setError("Çalışma durumu doğrulanamadı. Yenileyip tekrar dene.");
      }
    }
  }, [enabled]);
  useEffect(() => {
    if (!enabled) return;
    void load();
    const refresh = () => void load();
    window.addEventListener("kpss:execution-changed", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      generation.current++;
      window.removeEventListener("kpss:execution-changed", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [enabled, load]);

  async function start(taskId: string) {
    if (!enabled || pending.current || !state.ready) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      const active = await callAppApi<SessionRead>("/study-sessions/active", { method: "GET" });
      if (active.session) {
        navigate("/session");
        return;
      }
      const today = await callAppApi<TodayRead>("/initial-plan/today", { method: "GET" });
      const eligible = today.supported && today.tasks.some(task => task.id === taskId && !["completed", "cancelled", "missed", "blocked"].includes(task.status))
        && today.summary.dailyPlan.tasks.some(task => task.id === taskId && task.minutes > 0);
      if (!eligible) throw new Error("TASK_NOT_ELIGIBLE");
      // Reuses the existing Today start endpoint and entry source. No session is created on mount.
      const result = await callAppApi<SessionRead>("/study-sessions/start", { method: "POST", body: { taskId, entrySource: "web" } });
      if (!result.session?.id || result.session.task_id !== taskId) throw new Error("SESSION_NOT_VERIFIED");
      window.dispatchEvent(new Event("kpss:execution-changed"));
      navigate("/session");
    } catch (caught) {
      if (caught instanceof AppApiError && caught.code === "ACTIVE_SESSION_EXISTS") {
        const active = await callAppApi<SessionRead>("/study-sessions/active", { method: "GET" }).catch(() => null);
        if (active?.session) { navigate("/session"); return; }
      }
      setError(caught instanceof AppApiError ? FRIENDLY_API_ERRORS[caught.code] ?? "Çalışma başlatılamadı. Yenileyip tekrar dene." : "Çalışma başlatılamadı. Yenileyip tekrar dene.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return { ...state, busy, error, start, retry: load };
}
