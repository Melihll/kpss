import { useEffect, useState } from "react";
import { callAppApi } from "../lib/app-api";
import { progressToday, summarizeProgressSessions, validProgressDate, type ProgressSession, type TopicProjection } from "../lib/progress-insights";
import { supabase } from "../lib/supabase";

type History = ReturnType<typeof summarizeProgressSessions>;
type Snapshot = {
  today: string;
  history?: History;
  projection?: TopicProjection;
  examDate?: string | null;
  historyError?: boolean;
  projectionError?: boolean;
  noProfile?: boolean;
};

async function readProfile(userId: string, signal: AbortSignal) {
  const { data, error } = await supabase.from("exam_profiles").select("id,target_exam_date,exam_editions(exam_date)")
    .eq("user_id", userId).eq("status", "active").abortSignal(signal).maybeSingle();
  if (error) throw error;
  return data;
}

async function readSessions(userId: string, profileId: string, through: string, signal: AbortSignal) {
  const rows: ProgressSession[] = [];
  let total: number | null = null;
  const pageSize = 500;
  do {
    const result = await supabase.from("study_sessions")
      .select("id,started_at,duration_minutes,subject_id,subjects(name)", { count: "exact" })
      .eq("user_id", userId).eq("exam_profile_id", profileId).eq("status", "completed")
      .lte("started_at", through).order("started_at").order("id")
      .range(rows.length, rows.length + pageSize - 1).abortSignal(signal);
    if (result.error || result.count === null || (total !== null && result.count !== total)) throw new Error("STUDY_HISTORY_UNAVAILABLE");
    total = result.count;
    rows.push(...result.data);
    if (rows.length < total && result.data.length === 0) throw new Error("STUDY_HISTORY_INCOMPLETE");
  } while (rows.length < total);
  if (rows.length !== total) throw new Error("STUDY_HISTORY_INCOMPLETE");
  return rows;
}

export function useProgressInsights(userId: string | undefined) {
  const [revision, setRevision] = useState(0);
  const [snapshot, setSnapshot] = useState<{ userId: string; revision: number; data: Snapshot }>();

  useEffect(() => {
    const refresh = () => setRevision(value => value + 1);
    window.addEventListener("kpss:execution-changed", refresh);
    window.addEventListener("kpss:profile-changed", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("kpss:execution-changed", refresh);
      window.removeEventListener("kpss:profile-changed", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    const { signal } = controller;
    const now = new Date();
    const today = progressToday(now);
    const publish = (update: Omit<Snapshot, "today">) => {
      if (signal.aborted) return;
      setSnapshot(previous => ({
        userId, revision, data: {
          today,
          ...(previous?.userId === userId && previous.revision === revision ? previous.data : {}),
          ...update,
        },
      }));
    };

    void readProfile(userId, signal).then(profile => {
      if (signal.aborted) return;
      if (!profile) { publish({ noProfile: true }); return; }
      const edition = Array.isArray(profile.exam_editions) ? profile.exam_editions[0] : profile.exam_editions;
      const candidate = profile.target_exam_date ?? edition?.exam_date;
      const examDate = validProgressDate(candidate) ? candidate : null;
      // Verify authority again before displaying results from either request.
      async function verify() {
        const [current, auth] = await Promise.all([readProfile(userId!, signal), supabase.auth.getSession()]);
        if (auth.error || auth.data.session?.user.id !== userId || current?.id !== profile!.id) throw new Error("STUDY_PROFILE_CHANGED");
      }
      void readSessions(userId, profile.id, now.toISOString(), signal)
        .then(async rows => {
          await verify();
          publish({ history: summarizeProgressSessions(rows, today) });
        }).catch(() => publish({ historyError: true }));
      void callAppApi<TopicProjection>("/progress/projection", { method: "GET", expectedUserId: userId })
        .then(async projection => {
          await verify();
          publish({ projection, examDate });
        }).catch(() => publish({ projectionError: true }));
    }).catch(() => publish({ historyError: true, projectionError: true }));

    return () => controller.abort();
  }, [revision, userId]);

  return {
    ...(snapshot?.userId === userId && snapshot?.revision === revision ? snapshot?.data : undefined),
    retry: () => setRevision(value => value + 1),
  };
}
