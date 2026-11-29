import { useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import { useWeeklyStudyView } from "../../hooks/useWeeklyStudyView";
import { istanbulCalendarDay } from "../../lib/exam-countdown";
import { compactMinutesLabel } from "../../lib/roadmap";
import { studyStreakSnapshot } from "../../lib/study-streak";
import { weeklyActuals } from "../../lib/weekly-performance";
import { Icon } from "../Icon";
import { ExamCountdown } from "./ExamCountdown";
import { WeeklyStudyStreak } from "./streak/WeeklyStudyStreak";

const phoneQuery = "(max-width: 600px)";
function subscribe(onChange: () => void) {
  if (typeof window.matchMedia !== "function") return () => undefined;
  const query = window.matchMedia(phoneQuery);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
const isPhone = () => typeof window.matchMedia === "function" && window.matchMedia(phoneQuery).matches;
const noPhone = () => false;
const noPhoneSubscription = () => () => undefined;

export function useTodayPhone(enabled: boolean) {
  return useSyncExternalStore(enabled ? subscribe : noPhoneSubscription, enabled ? isPhone : noPhone, noPhone);
}

export function TodayWeekStreak({ reduced, withHeading = false }: { reduced: boolean; withHeading?: boolean }) {
  const { data, loading, error } = useWeeklyStudyView();
  const today = istanbulCalendarDay();
  const actuals = !loading && !error && data && data.weekStart === data.currentWeek && data.today === today ? weeklyActuals(data) : null;
  // The weekly read certifies recorded activity for individual days. It does not certify an unbroken history.
  const evidence = studyStreakSnapshot({ today, timezone: "Europe/Istanbul", days: (actuals?.days ?? []).map(day => ({
    date: day.date, completedSessionMinutes: day.minutes,
  })) });
  const snapshot = evidence && { ...evidence, current: null, longest: null };
  const count = snapshot?.week.filter(day => day.status === "active").length;
  const week = <WeeklyStudyStreak snapshot={snapshot} reduced={reduced} presentation="week" detailsLabel="Çalışma serisi detayları" />;
  return withHeading ? <section className="live-mobile-streak" aria-label="Haftalık çalışma serisi" aria-busy={loading}>
    <div className="live-streak-heading"><h2>Haftalık çalışma serisi</h2>{actuals?.total != null && <span>{count}/7 gün</span>}</div>
    {week}
  </section> : week;
}

export function TodayMobileHeader({ date, minutes, countdown, onCoach, streak }: {
  date: string; minutes: number | null; countdown: ComponentProps<typeof ExamCountdown>; onCoach: () => void; streak?: ReactNode;
}) {
  return <header className="live-mobile-today">
    <div><span className="live-today-label">Bugün</span><h1>{date}</h1></div>
    <div className="live-today-stats">
      <ExamCountdown {...countdown} />
      <div className="live-today-minutes" aria-label="Bugün çalışılan süre">
        <strong>{minutes === null ? "—" : compactMinutesLabel(minutes)}</strong><span>Bugün çalışılan süre</span>
      </div>
    </div>
    <button type="button" className="live-today-coach" onClick={onCoach}><Icon name="user" size={17} />Koça Sor</button>
    {streak ?? <TodayWeekStreak reduced={countdown.reduced ?? false} withHeading />}
  </header>;
}
