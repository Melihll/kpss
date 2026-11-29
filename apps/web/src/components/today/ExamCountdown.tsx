import { useEffect, useState, type MutableRefObject } from "react";
import type { RoadmapResponse } from "../../lib/roadmap";
import { istanbulCalendarDay, verifiedExamCountdown } from "../../lib/exam-countdown";
import { CountUp } from "../motion/CountUp";

export function ExamCountdown({ strategy, visible, reduced, seen }: {
  strategy: RoadmapResponse["strategy"] | undefined; visible: boolean; reduced: boolean; seen: MutableRefObject<Set<string>>;
}) {
  const [, setDay] = useState(() => istanbulCalendarDay());
  useEffect(() => {
    if (!visible) return;
    const timer = window.setInterval(() => setDay(istanbulCalendarDay()), 60_000);
    return () => window.clearInterval(timer);
  }, [visible]);
  const countdown = verifiedExamCountdown(strategy);
  if (!countdown) return <div className="exam-countdown is-unknown" role="group" aria-label="Sınav tarihi doğrulanamadı"><strong>—</strong><span>Sınav tarihi doğrulanamadı</span></div>;
  if (countdown.past) return <div className="exam-countdown is-unknown"><span>Hedef tarih geçti</span></div>;
  return <div className="exam-countdown" data-long={String(countdown.days).length > 3} role="group" aria-label={`${countdown.days} gün kaldı`} title={`Hedef sınav: ${new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${countdown.date}T12:00:00Z`))}`}>
    <CountUp to={countdown.days} onceKey={countdown.date} seen={seen} enabled={visible} reduced={reduced} />
    <span className="exam-count-label">gün kaldı</span>
  </div>;
}
