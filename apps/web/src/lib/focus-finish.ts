import { AppApiError, callAppApi } from "./app-api";
import { supabase } from "./supabase";

export interface FocusFinishScope {
  userId: string;
  profileId: string;
  sessionId: string;
}

export async function requireFocusProfile({ userId, profileId }: FocusFinishScope) {
  const { data: auth, error: authError } = await supabase.auth.getSession();
  if (authError) throw authError;
  if (auth.session?.user.id !== userId) throw new AppApiError("UNAUTHORIZED", "Çalışma oturumu değişti.");
  const { data, error } = await supabase.from("exam_profiles").select("id")
    .eq("user_id", userId).eq("id", profileId).eq("status", "active").maybeSingle();
  if (error) throw error;
  if (data?.id !== profileId) throw new AppApiError("FOCUS_PROFILE_CHANGED", "Aktif çalışma profili değişti.");
}

export async function readFinishedFocusSession(scope: FocusFinishScope, discarded: boolean) {
  const { data, error } = await supabase.from("study_sessions").select("id,status,duration_minutes")
    .eq("id", scope.sessionId).eq("user_id", scope.userId).eq("exam_profile_id", scope.profileId).maybeSingle();
  if (error) throw error;
  if (data?.id === scope.sessionId && discarded && data.status === "cancelled") return 0;
  if (data?.id !== scope.sessionId || data.status !== "completed" || typeof data.duration_minutes !== "number"
    || !Number.isSafeInteger(data.duration_minutes) || data.duration_minutes <= 0) {
    throw new AppApiError("FOCUS_FINISH_UNVERIFIED", "Çalışma kaydı doğrulanamadı. Aynı bilgilerle tekrar dene.");
  }
  return data.duration_minutes;
}

export async function completeFocusTask(scope: FocusFinishScope, taskId: string) {
  const read = async () => {
    const { data, error } = await supabase.from("tasks").select("id,status,canonical_boundary")
      .eq("id", taskId).eq("user_id", scope.userId).eq("exam_profile_id", scope.profileId).maybeSingle();
    if (error) throw error;
    if (data?.id !== taskId) throw new AppApiError("TASK_NOT_FOUND", "Görev bulunamadı.");
    return data;
  };
  const task = await read();
  if (task.status === "completed") return;
  if (task.canonical_boundary != null) throw new AppApiError("FOCUS_TASK_EVIDENCE_REQUIRED", "Bu görev kayıtlı materyal ilerlemesiyle tamamlanır.");
  await callAppApi(`/tasks/${taskId}/complete`, { method: "POST", expectedUserId: scope.userId });
  if ((await read()).status !== "completed") throw new AppApiError("FOCUS_TASK_EVIDENCE_REQUIRED", "Görev tamamlanması doğrulanamadı.");
}
