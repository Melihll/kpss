import type { WeeklyStudyView } from "./weekly-study-view";

const finiteMinutes = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && Number.isInteger(value) && value >= 0;
const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value + "T12:00:00Z")) && new Date(value + "T12:00:00Z").toISOString().slice(0, 10) === value;
const shiftDate = (value: string, offset: number) => {
  const date = new Date(value + "T12:00:00Z"); date.setUTCDate(date.getUTCDate() + offset); return date.toISOString().slice(0, 10);
};

/** Present the existing actual-minutes read model; never infer actual from plan/credit. */
export function weeklyActuals(view: WeeklyStudyView | null) {
  if (!view || view.contractVersion !== "weekly-study-view-v1" || view.timezone !== "Europe/Istanbul" || !validDate(view.weekStart) || !validDate(view.today) || new Date(view.weekStart + "T12:00:00Z").getUTCDay() !== 1 || view.weekEnd !== shiftDate(view.weekStart, 6)) return null;
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = shiftDate(view.weekStart, i);
    const matches = view.days.filter(day => day.date === date);
    const source = matches.length === 1 ? matches[0] : null;
    const future = date > view.today;
    const minutes = source && finiteMinutes(source.actualMinutes) && !source.warnings.some(w => ["SESSION_DURATION_MISSING", "ACCOUNTING_INCONSISTENT"].includes(w)) && (!future || source.actualMinutes === 0) ? source.actualMinutes : null;
    return { date, future, minutes };
  });
  const total = view.days.length === 7 && finiteMinutes(view.totals.actualMinutes) && days.every(day => day.minutes !== null) && days.reduce((sum, day) => sum + (day.minutes ?? 0), 0) === view.totals.actualMinutes ? view.totals.actualMinutes : null;
  return { days, total };
}

export function previousPerformanceWeek(view: WeeklyStudyView | null) {
  if (!view || !weeklyActuals(view) || view.weekStart !== view.currentWeek) return null;
  const previous = shiftDate(view.weekStart, -7);
  return view.knownHistoricalWeeks.includes(previous) ? previous : null;
}

export function compareWeeklyActuals(current: WeeklyStudyView | null, previous: WeeklyStudyView | null) {
  const week = previousPerformanceWeek(current);
  if (!week || !previous || previous.weekStart !== week || previous.profileId !== current!.profileId || previous.today !== current!.today || previous.currentWeek !== current!.currentWeek) return null;
  const now = weeklyActuals(current)?.total, before = weeklyActuals(previous)?.total;
  if (now == null || before == null) return null;
  return { previous: before, delta: now - before, toExceed: now > before ? 0 : before - now + 1 };
}

export const performanceMinutes = (minutes: number) => minutes >= 60 ? `${Math.floor(minutes / 60)} sa${minutes % 60 ? ` ${minutes % 60} dk` : ""}` : `${minutes} dk`;
