import type { RoadmapTask } from "./roadmap";

/** Status is authoritative task state, never a duration/credit/page comparison. */
export function todayTaskStatus(status: string): string {
  return ({ ready: "Hazır", pending: "Bekliyor", planned: "Planlandı", in_progress: "Başlanmış", completed: "Tamamlandı", deferred: "Ertelendi", missed: "Kaçırıldı", blocked: "Engelli" } as Record<string, string>)[status] ?? "Durum bilinmiyor";
}

export function todayTaskTarget(task: RoadmapTask, dailyMinutes: ReadonlyMap<string, number>): number | null {
  const value = task.status === "completed" ? task.estimated_minutes : dailyMinutes.get(task.id);
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}
