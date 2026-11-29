/** ADAPTED from Trophy UI StreakCard and its internal week calendar — MIT.
 * Copyright (c) 2026 Trophy. trophyso/ui@040f56d1773568a84cb8ebf50d53807ef36d791d.
 * Full license: public/licenses/TROPHY_UI_MIT.txt. No Trophy SDK, Tailwind or Radix dependency.
 */
import { forwardRef, useId, useState, type CSSProperties, type HTMLAttributes } from "react";
import { Icon } from "../../Icon";
import type { StudyStreakSnapshot } from "../../../lib/study-streak";

const DAYS = [["Pzt", "Pazartesi"], ["Sal", "Salı"], ["Çar", "Çarşamba"], ["Per", "Perşembe"], ["Cum", "Cuma"], ["Cmt", "Cumartesi"], ["Paz", "Pazar"]] as const;
const LABEL = { active: "kaydedilmiş çalışma var", rest: "çalışma kaydı yok", unknown: "veri doğrulanamadı", future: "gelecek gün" };
const localDate = (date: string) => new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", timeZone: "Europe/Istanbul" }).format(new Date(date + "T12:00:00Z"));
export interface StreakCardProps extends HTMLAttributes<HTMLElement> {
  snapshot: StudyStreakSnapshot; onActionClick: () => void; demo?: boolean;
}
export const StreakCard = forwardRef<HTMLElement, StreakCardProps>(function StreakCard(
  { snapshot, onActionClick, demo = false, className = "", ...props }, ref,
) {
  const [isHowItWorksOpen, setIsHowItWorksOpen] = useState(false);
  const howItWorksContentId = useId();
  return <section ref={ref} className={`study-streak-card ${className}`} {...props}>
    <header><div><Icon name="repeat" /><h2>Çalışma serisi</h2></div><button type="button" className="study-streak-close" onClick={onActionClick} aria-label="Çalışma serisi kartını kapat"><Icon name="close" /></button></header>
    <p className="study-streak-current">{snapshot.current ?? "—"}<span>{snapshot.current === null ? "seri doğrulanamadı" : "günlük seri"}</span>{demo && <small>DEMO</small>}</p>
    <p className="study-streak-week-label">{demo ? "Örnek hafta" : "Bu hafta"} · {localDate(snapshot.week[0]!.date)} – {localDate(snapshot.week[6]!.date)}</p>
    {/* Trophy week-view structure retained internally; no additional library component installed.
        Read-only cells are a named list rather than seven no-op focusable buttons. */}
    <ol className="study-streak-week" aria-label="Pazartesiden pazara çalışma kayıtları">
      {snapshot.week.map((day, index) => <li key={day.date} className={`is-${day.status}${day.date === snapshot.today ? " is-today" : ""}`} aria-label={`${localDate(day.date)} ${DAYS[index]![1]}: ${LABEL[day.status]}${day.date === snapshot.today ? demo ? ", örnek bugün" : ", bugün" : ""}`} aria-current={day.date === snapshot.today ? "date" : undefined} style={{ "--streak-delay": `${index * 35}ms` } as CSSProperties}>
        <span className="study-streak-cell" aria-hidden="true">{day.status === "active" ? <Icon name="check" size={17} /> : day.status === "unknown" ? "?" : <span className="study-streak-idle-dot" />}</span><span aria-hidden="true">{DAYS[index]![0]}</span>
      </li>)}
    </ol>
    {snapshot.longest !== null && <div className="study-streak-stats" aria-label="Seri istatistikleri"><p>En uzun seri<strong>{snapshot.longest}<span> gün</span></strong></p><p>Bu hafta<strong>{snapshot.week.filter(day => day.status === "active").length}<span> çalışma günü</span></strong></p></div>}
    <p className="study-streak-description">{snapshot.current === null ? "Eksik günler tamamlanmış sayılmaz. Seri için doğrulanmış geçmiş gerekir." : "Kaydedilen her çalışma günü, devamlılığına bir adım ekler."}</p>
    <div className="study-streak-how"><button type="button" aria-expanded={isHowItWorksOpen} aria-controls={howItWorksContentId} onClick={() => setIsHowItWorksOpen(open => !open)}>Seri nasıl hesaplanır?<span aria-hidden="true">{isHowItWorksOpen ? "−" : "+"}</span></button>
      {isHowItWorksOpen && <ul id={howItWorksContentId}><li>Yalnız pozitif süreli, tamamlanmış ve kaydedilmiş çalışma sayılır. Giriş yapmak yetmez.</li><li>Günler Türkiye saatine göre değerlendirilir. Bugün henüz çalışmadıysan dünkü seri gün sonuna kadar korunur.</li><li>Tam bir gün çalışma kaydı olmadan geçerse seri sıfırlanır. Eksik geçmişten seri tahmin edilmez.</li></ul>}
    </div>
    {demo && <p className="study-streak-demo-note">Sentetik örnek · {localDate(snapshot.today)} · Gerçek çalışma geçmişi değildir.</p>}
  </section>;
});
