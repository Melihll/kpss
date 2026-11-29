import type { CSSProperties } from "react";
import { useMotion } from "../motion/MotionPreference";
import "./weekly-streak-demo.css";

const DAYS = [
  ["Pzt", "Pazartesi"], ["Sal", "Salı"], ["Çar", "Çarşamba"], ["Per", "Perşembe"],
  ["Cum", "Cuma"], ["Cmt", "Cumartesi"], ["Paz", "Pazar"],
] as const;

/** Explicit mock presentation. No history reads, calendar inference or streak calculation. */
export function WeeklyStreakDemo({ streakCount, completedDays, today, reduced = false }: {
  streakCount: number; completedDays: readonly number[]; today: number; reduced?: boolean;
}) {
  const motion = useMotion();
  if (!Number.isSafeInteger(streakCount) || streakCount < 0 || !Number.isInteger(today) || today < 0 || today > 6 ||
    new Set(completedDays).size !== completedDays.length || completedDays.some(day => !Number.isInteger(day) || day < 0 || day > today)) return null;
  return <aside className="weekly-streak-demo" aria-label="Haftalık çalışma devamlılığı — DEMO, gerçek çalışma geçmişi değil" data-motion={reduced || motion.reduced ? "reduced" : "full"}>
    <ol aria-label={`Örnek hafta; bugün ${DAYS[today]![1]}`}>
      {DAYS.map(([short, name], index) => {
        const done = completedDays.includes(index), current = index === today, future = index > today;
        const status = future ? "gelecek gün" : done ? "örnek çalışma kaydı var" : "örnek çalışma kaydı yok";
        return <li key={short} className={`${done ? "is-complete" : ""} ${current ? "is-today" : ""} ${future ? "is-future" : ""}`} aria-label={`${name}: ${status}${current ? ", örnek bugün" : ""}`} aria-current={current ? "date" : undefined} style={{"--streak-delay":`${index * 45}ms`} as CSSProperties}>
          <span className="weekly-streak-day">{short}</span><span className="weekly-streak-dot" aria-hidden="true">{done && <svg viewBox="0 0 16 16"><path d="m4 8 2.6 2.6L12 5.5" /></svg>}</span>
        </li>;
      })}
    </ol>
    <p><strong aria-label={`${streakCount} günlük seri`}><span>{streakCount}</span><span className="weekly-streak-caption"> günlük seri</span></strong><small>DEMO<span className="weekly-streak-example-day"> · {DAYS[today]![0]}</span></small></p>
  </aside>;
}
