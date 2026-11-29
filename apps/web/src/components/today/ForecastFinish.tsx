import { useEffect, useRef, useState, type RefObject } from "react";
import { useMotion } from "../motion/MotionPreference";
import { Icon } from "../Icon";

/** Presentation of an already-qualified forecast. No estimate calculation or fetch. */
export function ForecastFinish({ date, weeklyMinutes, resourceId, seen, visible }: { date: string; weeklyMinutes: number; resourceId: string; seen: RefObject<Set<string>>; visible: boolean }) {
  const { reduced } = useMotion();
  const key = `${resourceId}:${date}`;
  const element = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(() => seen.current.has(key));
  useEffect(() => {
    if (!visible) return;
    if (seen.current.has(key)) { setShown(true); return; }
    const show = () => { seen.current.add(key); setShown(true); };
    if (reduced || typeof IntersectionObserver === "undefined") { show(); return; }
    const io = new IntersectionObserver(([entry]) => { if (entry?.isIntersecting) { show(); io.disconnect(); } }, {threshold:.25});
    if (element.current) io.observe(element.current);
    return () => io.disconnect();
  }, [key, reduced, seen, visible]);
  return <div ref={element} className="forecast-finish" data-shown={shown || undefined} data-motion={reduced ? "reduced" : "full"}>
    <Icon name="calendar" size={18} aria-hidden="true" />
    <p className="study-estimate-date"><time dateTime={date}>{new Intl.DateTimeFormat("tr-TR", {day:"numeric",month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(`${date}T12:00:00Z`))}</time><span> civarı</span></p>
    <p className="study-detail-note">Plan tahmini · haftalık {weeklyMinutes} dk payına göre. Değişebilir.</p>
  </div>;
}
