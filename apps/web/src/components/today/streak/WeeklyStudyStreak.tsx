import { createPortal } from "react-dom";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useMotion } from "../../motion/MotionPreference";
import type { StudyStreakSnapshot } from "../../../lib/study-streak";
import { StreakBadge } from "./StreakBadge";
import { StreakCard } from "./StreakCard";
import "./study-streak.css";
import "./streak-badge-premium.css";
import "./streak-inline-week.css";

const WEEK_DAYS=["Pzt","Sal","Çar","Per","Cum","Cmt","Paz"];
const DAY_STATUS={active:"kaydedilmiş çalışma var",rest:"çalışma kaydı yok",unknown:"veri doğrulanamadı",future:"gelecek gün"};

/** Controlled read-only presentation. Null/absent authoritative snapshot hides the feature. */
export function WeeklyStudyStreak({ snapshot, demo = false, reduced = false, badgeVariant = "flame", presentation = "badge", detailsLabel }: { snapshot: StudyStreakSnapshot | null; demo?: boolean; reduced?: boolean; badgeVariant?: "flame" | "bolt" | "classic"; presentation?: "badge" | "week"; detailsLabel?: string }) {
  const motion = useMotion(), off = reduced || motion.reduced;
  const [mobile,setMobile]=useState(()=>typeof window.matchMedia === "function" && window.matchMedia("(max-width: 800px)").matches);
  useEffect(()=>{if(typeof window.matchMedia!=="function")return;const query=window.matchMedia("(max-width: 800px)");const update=()=>setMobile(query.matches);query.addEventListener("change",update);return()=>query.removeEventListener("change",update);},[]);
  const [phase, setPhase] = useState<"closed" | "open" | "closing">("closed");
  const host = useRef<HTMLDivElement>(null), badge = useRef<HTMLButtonElement>(null), card = useRef<HTMLElement>(null);
  const dialogId = useId(), headingId = useId();
  const close = useCallback((restore = true) => { setPhase(off ? "closed" : "closing"); if (restore) badge.current?.focus(); }, [off]);
  useEffect(() => {
    if (phase !== "closing") return;
    const timer = window.setTimeout(() => setPhase("closed"), 160); return () => window.clearTimeout(timer);
  }, [phase]);
  useEffect(() => {
    if (phase !== "open") return;
    card.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); close(); } };
    const outside = (event: PointerEvent) => { if (event.target instanceof Node && !host.current?.contains(event.target) && !card.current?.contains(event.target)) close(false); };
    document.addEventListener("keydown", key); document.addEventListener("pointerdown", outside);
    return () => { document.removeEventListener("keydown", key); document.removeEventListener("pointerdown", outside); };
  }, [phase, close]);
  if (!snapshot) return null;
  const popup=phase !== "closed" ? <div className="study-streak-popover" id={dialogId} role="dialog" aria-labelledby={headingId} aria-modal="false" aria-hidden={phase === "closing" || undefined} inert={phase === "closing" || undefined} data-state={phase}><StreakCard ref={card} snapshot={snapshot} demo={demo} onActionClick={() => close()} aria-label={`${demo ? "DEMO: " : ""}Haftalık çalışma serisi`} /><span id={headingId} className="study-streak-sr">Haftalık çalışma serisi</span></div> : null;
  return <div className="weekly-study-streak" ref={host} data-motion={off ? "reduced" : "full"} data-demo={demo || undefined} onBlur={event => { if (phase === "open" && event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget) && !card.current?.contains(event.relatedTarget)) close(false); }}>
    {presentation === "week" ? <div className="study-streak-inline">
      <ol className="study-streak-inline-days" aria-label={`${demo ? "DEMO: " : ""}Haftalık çalışma günleri`}>
        {snapshot.week.map((day,index)=><li key={day.date} className={`is-${day.status}${day.date < snapshot.today ? " is-past" : ""}`} aria-label={`${WEEK_DAYS[index]}: ${DAY_STATUS[day.status]}${day.date === snapshot.today ? ", bugün" : ""}`} aria-current={day.date===snapshot.today?"date":undefined}><span className="study-streak-inline-dot" aria-hidden="true">{day.status==="active"?"✓":day.status==="unknown"?"?":""}</span><span aria-hidden="true">{WEEK_DAYS[index]}</span></li>)}
      </ol>
      <button type="button" ref={badge} className="study-streak-details-trigger" aria-expanded={phase === "open"} aria-controls={phase !== "closed" ? dialogId : undefined} aria-haspopup="dialog" onClick={() => phase === "open" ? close() : setPhase("open")}><span>{detailsLabel ?? "Detaylar için tıkla"}</span>{detailsLabel && <i aria-hidden="true">›</i>}{demo && <small>DEMO</small>}</button>
    </div> : <StreakBadge ref={badge} length={snapshot.current} demo={demo} variant={badgeVariant} aria-expanded={phase === "open"} aria-controls={phase !== "closed" ? dialogId : undefined} aria-haspopup="dialog" onClick={() => phase === "open" ? close() : setPhase("open")} />}
    {mobile ? createPortal(<div className="weekly-study-streak streak-mobile-root" data-motion={off ? "reduced" : "full"}>{popup}</div>,document.body) : popup}  </div>;
}
