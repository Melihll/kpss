/** Presentation-only daily evidence. A missing date is UNKNOWN, never a rest/completed day.
 * No existing API currently certifies complete history; do not infer this input from plans/login.
 */
export interface StudyDayEvidence { date: string; completedSessionMinutes: number | null }
export interface StudyStreakInput {
  today: string;
  timezone: "Europe/Istanbul";
  days: readonly StudyDayEvidence[];
  /** Earliest day of explicitly complete recorded history; omit if coverage is not proven. */
  completeHistoryStart?: string;
}
export type StreakDay = { date: string; status: "active" | "rest" | "unknown" | "future" };
export interface StudyStreakSnapshot {
  today: string; week: StreakDay[]; current: number | null; longest: number | null;
}
const validDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s + "T12:00:00Z")) && new Date(s + "T12:00:00Z").toISOString().slice(0, 10) === s;
export function shiftStreakDate(s: string, offset: number) {
  const d = new Date(s + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + offset); return d.toISOString().slice(0, 10);
}
export function studyStreakSnapshot(input: StudyStreakInput): StudyStreakSnapshot | null {
  if (!validDate(input.today) || input.timezone !== "Europe/Istanbul" || input.days.some(d => !validDate(d.date)) || new Set(input.days.map(d => d.date)).size !== input.days.length || (input.completeHistoryStart && (!validDate(input.completeHistoryStart) || input.completeHistoryStart > input.today))) return null;
  const evidence = new Map(input.days.map(d => [d.date, d.completedSessionMinutes]));
  const status = (date: string): StreakDay["status"] => {
    if (date > input.today) return "future";
    const minutes = evidence.get(date);
    return typeof minutes !== "number" || !Number.isSafeInteger(minutes) || minutes < 0 ? "unknown" : minutes > 0 ? "active" : "rest";
  };
  const monday = shiftStreakDate(input.today, -((new Date(input.today + "T12:00:00Z").getUTCDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => { const date = shiftStreakDate(monday, i); return { date, status: status(date) }; });
  let current: number | null = null;
  if (status(input.today) !== "unknown") {
    let date = status(input.today) === "active" ? input.today : shiftStreakDate(input.today, -1);
    let count = 0;
    // At most one iteration per supplied day. Absent/unproven boundary remains unknown.
    for (let i = 0; i <= input.days.length; i++) {
      if (input.completeHistoryStart && date < input.completeHistoryStart) { current = count; break; }
      const state = status(date);
      if (state === "unknown") break;
      if (state === "rest") { current = count; break; }
      count++; date = shiftStreakDate(date, -1);
    }
  }
  let longest: number | null = null;
  if (input.completeHistoryStart) {
    let date = input.completeHistoryStart, run = 0, max = 0;
    for (let i = 0; i <= input.days.length; i++) {
      if (date > input.today) { longest = max; break; }
      const state = status(date); if (state === "unknown") break;
      run = state === "active" ? run + 1 : 0; max = Math.max(max, run); date = shiftStreakDate(date, 1);
    }
  }
  return { today: input.today, week, current, longest };
}
