import { useEffect, useRef, useState, type MutableRefObject } from "react";

/** ADAPTED from React Bits CountUp count mode (14330e6).
 * MIT + Commons Clause; see COUNT_UP_LICENSE.md. Native IO/rAF replaces motion/react;
 * roll/hover replay omitted. Parent-owned once keys survive Today/Focus navigation.
 */
export function CountUp({ to, onceKey, seen, enabled = true, reduced = false, duration = 900 }: {
  to: number; onceKey: string; seen: MutableRefObject<Set<string>>; enabled?: boolean; reduced?: boolean; duration?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [value, setValue] = useState(to);
  useEffect(() => {
    let frame = 0;
    let observer: IntersectionObserver | undefined;
    let cancelled = false;
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const finish = () => { cancelAnimationFrame(frame); if (!cancelled) setValue(to); };
    const start = () => {
      if (seen.current.has(onceKey)) { finish(); return; }
      seen.current.add(onceKey);
      if (reduced || media?.matches || duration <= 0) { finish(); return; }
      let startedAt: number | null = null;
      setValue(0);
      const update = (now: number) => {
        if (cancelled) return;
        startedAt ??= now;
        const progress = Math.min(1, (now - startedAt) / duration);
        const eased = progress >= 1 ? 1 : (1 - Math.pow(2, -10 * progress)) / (1 - Math.pow(2, -10));
        setValue(Math.round(to * eased));
        if (progress < 1) frame = requestAnimationFrame(update);
      };
      frame = requestAnimationFrame(update);
    };
    const onPreference = () => { if (media?.matches) { seen.current.add(onceKey); observer?.disconnect(); finish(); } };
    media?.addEventListener?.("change", onPreference);
    if (!enabled || reduced || media?.matches || seen.current.has(onceKey)) {
      if (enabled) seen.current.add(onceKey);
      setValue(to);
    } else if (typeof IntersectionObserver === "function" && ref.current) {
      observer = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) { observer?.disconnect(); start(); } }, { threshold: 0.1 });
      observer.observe(ref.current);
    } else start();
    return () => { cancelled = true; cancelAnimationFrame(frame); observer?.disconnect(); media?.removeEventListener?.("change", onPreference); };
  }, [to, onceKey, seen, enabled, reduced, duration]);
  return <span ref={ref} aria-hidden="true" className="exam-count-number" style={{ minWidth: `${String(to).length}ch` }}>{value}</span>;
}
