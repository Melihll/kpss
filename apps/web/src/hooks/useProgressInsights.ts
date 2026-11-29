import { useCallback } from "react";
import { callAppApi } from "../lib/app-api";
import { progressToday, summarizeProgressSessions, type ProgressSession, type TopicProjection } from "../lib/progress-insights";
import { supabase } from "../lib/supabase";
import { useProductRead, useProductReadScope, type ProductScope } from "./useProductReads";

async function readSessions(userId: string, profileId: string, through: string) {
  const rows: ProgressSession[] = [];
  let total: number | null = null;
  const pageSize = 500;
  do {
    const result = await supabase.from("study_sessions")
      .select("id,started_at,duration_minutes,subject_id,subjects(name)", { count: "exact" })
      .eq("user_id", userId).eq("exam_profile_id", profileId).eq("status", "completed")
      .lte("started_at", through).order("started_at").order("id")
      .range(rows.length, rows.length + pageSize - 1);
    if (result.error || result.count === null || (total !== null && result.count !== total)) throw new Error("STUDY_HISTORY_UNAVAILABLE");
    total = result.count;
    rows.push(...result.data);
    if (rows.length < total && result.data.length === 0) throw new Error("STUDY_HISTORY_INCOMPLETE");
  } while (rows.length < total);
  if (rows.length !== total) throw new Error("STUDY_HISTORY_INCOMPLETE");
  return rows;
}

export async function readProgressHistory({ userId, profileId }: ProductScope, today: string) {
  return summarizeProgressSessions(await readSessions(userId, profileId, new Date().toISOString()), today);
}

export async function readProgressProjection({ userId, profileId }: ProductScope) {
  const result = await callAppApi<TopicProjection>("/progress/projection", { method: "GET", expectedUserId: userId });
  // This API selects the active profile server-side. Check that it is still our scope.
  const { data, error } = await supabase.from("exam_profiles").select("id")
    .eq("user_id", userId).eq("status", "active").maybeSingle();
  if (error || data?.id !== profileId) throw new Error("STUDY_PROFILE_CHANGED");
  return result;
}

export function useProgressInsights(userId: string | undefined) {
  const scope = useProductReadScope();
  const today = progressToday(new Date());
  const enabled = Boolean(scope && scope.userId === userId);
  const history = useProductRead(`progress-history:${today}`, useCallback(() => readProgressHistory(scope!, today), [scope, today]), enabled);
  const projection = useProductRead("progress-projection", useCallback(() => readProgressProjection(scope!), [scope]), enabled);
  return {
    today, noProfile: !enabled, examDate: enabled ? scope?.examDate : null,
    history: enabled ? history.data : null, historyError: enabled && history.error,
    projection: enabled ? projection.data : null, projectionError: enabled && projection.error,
    retry: () => void Promise.all([history.retry(), projection.retry()]),
  };
}
