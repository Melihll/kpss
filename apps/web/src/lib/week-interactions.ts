import type { WeekTask } from "./weekly-study-view";

export function isRemainingWeekTask(task: Pick<WeekTask, "status">) {
  return !["completed", "cancelled"].includes(task.status);
}

export function canQuickEditWeekTask(task: WeekTask, today: string, activeTaskId?: string) {
  return task.id !== activeTaskId && task.planned_date != null && task.planned_date >= today
    && ["planned", "ready", "rescheduled"].includes(task.status)
    && !task.progressMissing
    && task.source_reason === "manual"
    && !task.task_progress?.some(progress => progress.completed_minutes > 0 || progress.actual_study_minutes > 0);
}

export function validQuickWeekEdit(minutes: string, date: string, minDate: string, maxDate: string) {
  const value = Number(minutes);
  return Number.isSafeInteger(value) && value >= 10 && value <= 480 && value % 5 === 0
    && /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= minDate && date <= maxDate;
}
