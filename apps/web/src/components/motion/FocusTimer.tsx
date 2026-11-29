import { useEffect, useId, useState } from "react";
import { activeStudyElapsedSeconds, studyTimerLabel, type ActiveStudyElapsedInput } from "../../lib/study-session-timer";

export function FocusTimer({ elapsed, target, paused, clock }: {
  elapsed: number;
  target: number;
  paused: boolean;
  clock?: Omit<ActiveStudyElapsedInput, "nowMs">;
}) {
  const { startedAt, closedBreakSeconds, openBreakStartedAt } = clock ?? {};
  const [nowMs, setNowMs] = useState(Date.now);
  const gradient = useId();
  useEffect(() => {
    if (!startedAt) return;
    setNowMs(Date.now());
    if (paused) return;
    const tick = () => setNowMs(Date.now());
    const interval = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => { window.clearInterval(interval); document.removeEventListener("visibilitychange", tick); };
  }, [startedAt, closedBreakSeconds, openBreakStartedAt, paused]);

  if (!Number.isFinite(elapsed) || elapsed < 0 || !Number.isFinite(target) || target < 0) {
    return <div className="v5-focus-timer">Süre doğrulanamadı.</div>;
  }
  const seconds = startedAt && (!paused || openBreakStartedAt)
    ? activeStudyElapsedSeconds({ startedAt, nowMs, closedBreakSeconds, openBreakStartedAt })
    : elapsed * 60;
  const targetSeconds = target * 60;
  const progress = targetSeconds > 0 ? Math.min(100, seconds / targetSeconds * 100) : 0;
  return <section className="v5-focus-timer" aria-label="Oturum süreleri" data-paused={paused}>
    <div className="v5-timer-ring">
      <svg viewBox="0 0 220 220" aria-hidden="true">
        <defs><linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1"><stop className="v5-timer-ring-from" /><stop className="v5-timer-ring-to" offset="1" /></linearGradient></defs>
        <circle className="v5-timer-ring-track" cx="110" cy="110" r="99" />
        {progress > 0 && <circle className="v5-timer-ring-progress" cx="110" cy="110" r="99" pathLength="100"
          stroke={`url(#${gradient})`} strokeDasharray="100" strokeDashoffset={100 - progress} />}
      </svg>
      <div className="v5-timer-ring-center"><span>Geçen süre</span><strong role="timer" aria-live="off">{studyTimerLabel(seconds)}</strong><small>dakika:saniye</small></div>
    </div>
    <dl className="v5-timer-readouts">
      <div><dt>Hedef</dt><dd>{target > 0 ? `${target} dk` : "—"}</dd></div>
      <div><dt>Kalan</dt><dd>{target > 0 ? studyTimerLabel(Math.max(0, targetSeconds - seconds)) : "—"}</dd></div>
    </dl>
    {paused && <p role="status">Sayaç duraklatıldı. Mola çalışma süresine dahil değil.</p>}
  </section>;
}
