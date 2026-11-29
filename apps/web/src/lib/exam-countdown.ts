import type { RoadmapResponse } from "./roadmap";

export function istanbulCalendarDay(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Verify the existing /p48/roadmap noon-UTC calendar-day contract. No fallback exam date. */
export function verifiedExamCountdown(strategy: RoadmapResponse["strategy"] | undefined, now = new Date()) {
  const date = strategy?.targetExamDate;
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date ||
    !Number.isInteger(strategy?.daysToExam) || strategy!.daysToExam < 0) return null;
  const today = istanbulCalendarDay(now);
  const expected = Math.max(0, Math.ceil((Date.parse(`${date}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000));
  if (strategy!.daysToExam !== expected) return null;
  return { days: expected, date, past: date < today };
}
