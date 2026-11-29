const dayMs = 86_400_000;
const turkeyDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" });
const monthName = new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric", timeZone: "UTC" });
const dayName = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", timeZone: "UTC" });
const shortDayName = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", timeZone: "UTC" });
const mondayLabels = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];

const date = (value: string) => new Date(`${value}T12:00:00Z`);
const iso = (value: Date) => value.toISOString().slice(0, 10);
export function shiftProgressDay(value: string, days: number) {
  return iso(new Date(date(value).getTime() + days * dayMs));
}
export function progressToday(now: Date) { return turkeyDay.format(now); }
export function progressMonthLabel(month: string) { return monthName.format(date(`${month}-01`)); }
export function progressDayLabel(day: string, short = false) { return (short ? shortDayName : dayName).format(date(day)); }
export function validProgressDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(date(value).getTime()) && iso(date(value)) === value;
}
function shiftMonth(month: string, offset: number) {
  const value = date(`${month}-01`);
  value.setUTCMonth(value.getUTCMonth() + offset);
  return iso(value).slice(0, 7);
}
export function progressWeekStart(today: string) { return shiftProgressDay(today, -((date(today).getUTCDay() + 6) % 7)); }

export interface ProgressSession {
  started_at: string;
  duration_minutes: number | null;
  subject_id: string | null;
  subjects?: { name?: string | null } | Array<{ name?: string | null }> | null;
}
interface Session {
  day: string;
  minutes: number;
  subjectId: string | null;
  subjectName: string;
}
export function summarizeProgressSessions(rows: readonly ProgressSession[], today: string) {
  const sessions: Session[] = [];
  let incomplete = 0;
  for (const row of rows) {
    const time = new Date(row.started_at);
    const minutes = row.duration_minutes;
    if (!Number.isFinite(time.getTime()) || typeof minutes !== "number" || !Number.isSafeInteger(minutes) || minutes < 1) {
      incomplete++;
      continue;
    }
    const day = progressToday(time);
    if (day > today) continue;
    const subject = Array.isArray(row.subjects) ? row.subjects[0] : row.subjects;
    sessions.push({ day, minutes, subjectId: row.subject_id, subjectName: subject?.name?.trim() || (row.subject_id ? "Ders adı bulunamadı" : "Ders seçilmemiş") });
  }
  // A saved duration of four hours necessarily meets the session review system's long-open threshold.
  const longSessions = sessions.filter(row => row.minutes >= 240).sort((a, b) => b.minutes - a.minutes);
  return { sessions, incomplete, longSessions, ...summarize(sessions) };
}
export const formatProgressMinutes = (minutes: number) => minutes >= 60
  ? `${Math.floor(minutes / 60)} sa${minutes % 60 ? ` ${minutes % 60} dk` : ""}` : `${minutes} dk`;
function summarize(sessions: readonly Session[]) {
  return {
    minutes: sessions.reduce((total, row) => total + row.minutes, 0),
    days: new Set(sessions.map(row => row.day)).size,
    count: sessions.length,
  };
}
function between(sessions: readonly Session[], start: string, end: string) {
  return sessions.filter(row => row.day >= start && row.day <= end);
}
export function progressMonthOptions(history: ReturnType<typeof summarizeProgressSessions>, today: string) {
  const current = today.slice(0, 7);
  const months = new Set(Array.from({ length: 12 }, (_, index) => shiftMonth(current, -index)));
  for (const row of history.sessions) months.add(row.day.slice(0, 7));
  return [...months].sort().reverse();
}

export type ProgressPeriod = "week" | "previous-week" | "month";
export function progressPeriod(history: ReturnType<typeof summarizeProgressSessions>, today: string, period: ProgressPeriod, month: string) {
  const weekly = period !== "month";
  const currentWeek = progressWeekStart(today);
  const start = weekly ? shiftProgressDay(currentWeek, period === "previous-week" ? -7 : 0) : `${month}-01`;
  const end = weekly ? shiftProgressDay(start, 6) : shiftProgressDay(`${shiftMonth(month, 1)}-01`, -1);
  const compareStart = weekly ? shiftProgressDay(start, -7) : `${shiftMonth(month, -1)}-01`;
  const comparisonEnd = weekly ? shiftProgressDay(compareStart, 6) : shiftProgressDay(start, -1);
  const elapsedEnd = end < today ? end : today;
  const elapsed = elapsedEnd >= start ? Math.round((date(elapsedEnd).getTime() - date(start).getTime()) / dayMs) + 1 : 0;
  const comparable = (weekly && elapsed === 7) || (!weekly && end < today)
    ? comparisonEnd : shiftProgressDay(compareStart, Math.max(0, elapsed - 1));
  const compareEnd = comparable < comparisonEnd ? comparable : comparisonEnd;
  const current = between(history.sessions, start, elapsedEnd);
  const previous = between(history.sessions, compareStart, compareEnd);
  const subjects = new Map<string | null, { name: string; minutes: number; previous: number }>();
  for (const [items, field] of [[current, "minutes"], [previous, "previous"]] as const) {
    for (const row of items) {
      const subject = subjects.get(row.subjectId) ?? { name: row.subjectName, minutes: 0, previous: 0 };
      subject[field] += row.minutes;
      subjects.set(row.subjectId, subject);
    }
  }
  const bucketSize = weekly ? 1 : 7;
  const dayCount = Math.round((date(end).getTime() - date(start).getTime()) / dayMs) + 1;
  const comparisonDayCount = Math.round((date(comparisonEnd).getTime() - date(compareStart).getTime()) / dayMs) + 1;
  const buckets = Array.from({ length: weekly ? 7 : Math.ceil(Math.max(dayCount, comparisonDayCount) / bucketSize) }, (_, index) => {
    const offset = index * bucketSize;
    const from = shiftProgressDay(start, offset);
    const to = shiftProgressDay(start, Math.min(offset + bucketSize, dayCount) - 1);
    const fromPrevious = shiftProgressDay(compareStart, offset);
    const toPrevious = shiftProgressDay(compareStart, offset + bucketSize - 1);
    const compared = elapsed > 0 && fromPrevious <= compareEnd;
    const exists = offset < dayCount;
    return {
      label: weekly ? mondayLabels[index]! : `${offset + 1}–${Math.min(offset + bucketSize, Math.max(dayCount, comparisonDayCount))}`,
      labelFull: weekly ? progressDayLabel(from) : `${offset + 1}–${Math.min(offset + bucketSize, Math.max(dayCount, comparisonDayCount))}. gün`,
      minutes: exists && from <= elapsedEnd ? summarize(between(current, from, to)).minutes : null,
      previous: compared ? summarize(between(previous, fromPrevious, toPrevious)).minutes : null,
    };
  });
  const totals = summarize(current);
  const past = summarize(previous);
  return {
    ...totals, start, end: elapsedEnd, compareStart, compareEnd, past, buckets,
    subjects: [...subjects].map(([id, value]) => ({ id, ...value })).sort((a, b) => b.minutes - a.minutes || b.previous - a.previous || a.name.localeCompare(b.name, "tr")),
    partial: elapsedEnd < end,
    label: weekly ? `${progressDayLabel(start, true)} – ${progressDayLabel(elapsedEnd, true)}` : progressMonthLabel(month),
  };
}

export interface TopicProjection {
  completed: number;
  inProgress: number;
  remaining: number;
  weeksRemaining: number | null;
  projectedCompletionDate: string | null;
}
export type PaceMultiplier = 1 | 1.25 | 1.5;
export function progressForecast(projection: TopicProjection, today: string, examDate: string | null, pace: PaceMultiplier) {
  if (![projection.completed, projection.inProgress, projection.remaining].every(value => Number.isSafeInteger(value) && value >= 0)) return null;
  const remaining = projection.inProgress + projection.remaining;
  const total = remaining + projection.completed;
  if (!total) return null;
  const validExam = validProgressDate(examDate) && examDate >= today ? examDate : null;
  const validBaseline = validProgressDate(projection.projectedCompletionDate) && projection.projectedCompletionDate >= today
    && Number.isSafeInteger(projection.weeksRemaining) && projection.weeksRemaining! > 0;
  const weeks = remaining && validBaseline ? Math.ceil(projection.weeksRemaining! / pace) : null;
  const finish = weeks ? pace === 1 ? projection.projectedCompletionDate : shiftProgressDay(today, weeks * 7) : null;
  const status = !remaining ? "complete" : !finish ? "unknown" : !validExam ? "no-exam" : finish <= validExam ? "on-track" : "behind";
  const finishDays = finish ? Math.max(0, Math.round((date(finish).getTime() - date(today).getTime()) / dayMs)) : 0;
  const examDays = validExam ? Math.round((date(validExam).getTime() - date(today).getTime()) / dayMs) : 0;
  const scale = Math.max(finishDays, examDays, 1);
  return {
    status, total, completed: projection.completed, remaining, finish, weeks, examDate: validExam,
    examAt: validExam ? examDays / scale * 100 : null,
    finishAt: finish ? finishDays / scale * 100 : null,
  };
}
