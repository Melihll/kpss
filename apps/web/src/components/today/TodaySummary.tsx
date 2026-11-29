import { useMemo } from "react";
import { OrbitRingStats } from "../motion/OrbitRingStats";
import { useMotion } from "../motion/MotionPreference";
import { WeeklyDonut, weeklySubjectActuals } from "./WeeklyDonut";
import { Link } from "react-router-dom";
import { useWeeklyStudyView } from "../../hooks/useWeeklyStudyView";
import type { WeeklyStudyView } from "../../lib/weekly-study-view";
import { compactMinutesLabel } from "../../lib/roadmap";
import { Icon } from "../Icon";
import { WeeklyPerformanceCard } from "./WeeklyPerformanceCard";
import "./hybrid-performance.css";

export function WeeklyMiniChart({ data, loading, error, retry }: { data: WeeklyStudyView | null; loading: boolean; error: string | null; retry: () => unknown }) {
  const days = data?.days ?? [];
  const known = days.filter(day => day.date <= (data?.today ?? "") && day.actualMinutes != null && Number.isFinite(day.actualMinutes) && day.actualMinutes >= 0);
  const max = Math.max(1, ...known.map(day => day.actualMinutes!));
  return <div className="today-mini-chart"><Link to="/progress">Bu Hafta <Icon name="arrow" size={13} /></Link>
    {loading ? <p role="status">Yükleniyor…</p> : error || !data || !known.length ? <div className="today-chart-empty"><span>Çalışma verisi alınamadı.</span><button type="button" onClick={() => void retry()}>Yenile</button></div> : <>
      <div className="today-bars" role="list" aria-label="Haftalık kayıtlı çalışma dakikaları">{days.map(day => {
        const future = day.date > data.today;
        const value = known.includes(day) ? day.actualMinutes : null;
        const label = new Intl.DateTimeFormat("tr-TR", { weekday: "short", timeZone: "Europe/Istanbul" }).format(new Date(`${day.date}T12:00:00+03:00`));
        const description = future ? "Gelecek gün" : value == null ? "Veri eksik" : `${value} dk`;
        return <div className={`today-bar-column ${future ? "is-future" : ""}`} key={day.date} role="listitem" tabIndex={0} aria-label={`${label}: ${description}`}><span className="today-bar-tip">{description}</span><i className={value != null && value > 0 ? "has-study" : ""} style={{ height: `${value == null ? 8 : Math.max(3, value / max * 34)}px` }} /><small>{label}</small></div>;
      })}</div>{known.every(day => day.actualMinutes === 0) && <small className="today-zero-history">Henüz kayıtlı çalışma yok.</small>}
    </>}
  </div>;
}

export function TodaySummary({ completed, count, planned, studied, capacity, known }: { completed: number; count: number; planned: number; studied: number; capacity: number; known: boolean }) {
  const { reduced } = useMotion();
  const rings = useMemo(() => [
    { label: "Tamamlanan görev", value: completed, max: count, note: count + " görevden " + completed + " tamamlandı", orbit: "GÖREV · " + completed + " / " + count },
    { label: "Gerçek çalışma", value: studied, max: planned, unit: " dk", note: planned + " dk planlandı", orbit: "ÇALIŞMA · " + studied + " / " + planned + " DK" },
  ], [completed, count, studied, planned]);
  return <aside className="today-v42-summary hybrid-dashboard" aria-label="Bugünkü çalışma özeti">
    <section className="today-orbit-card">
      {known ? <OrbitRingStats rings={rings} label="Bugünün gerçek ilerlemesi" presentation="dashboard" motion={reduced ? "reduced" : "full"} /> : <p className="stats-unknown">—<small>İlerleme verileri henüz alınamadı.</small></p>}
      <Link className="today-capacity-card" to="/onboarding?step=capacity"><Icon name="countdown" size={23} /><span><strong>{known ? compactMinutesLabel(capacity) : "—"}</strong><small>Günlük kapasite</small></span></Link>
    </section>
    <WeeklyPerformanceCard />
  </aside>;
}

/** Keep useful actual history; compact links replace empty or repeated panels. */
export function TodayInsights({ onCoach }: { onCoach?: () => void }) {
  const weekly = useWeeklyStudyView();
  const slices = weeklySubjectActuals(weekly.data);
  const hasDistribution = !weekly.error && !weekly.loading && slices?.some(slice => Number.isFinite(slice.minutes) && slice.minutes > 0);
  return <aside className="today-secondary-summary" aria-label="Ek çalışma bilgileri">
    {hasDistribution && <WeeklyDonut slices={slices} />}
    <div className="today-secondary-links"><Link to="/progress">Haftalık ilerlemeyi incele <Icon name="arrow" size={14} /></Link><Link to="/week">Haftam <Icon name="arrow" size={14} /></Link>
      {weekly.error && <button type="button" onClick={() => void weekly.retry()}>Haftalık veriyi yenile</button>}
      {onCoach && <button type="button" onClick={onCoach}><Icon name="spark" size={16} />Koça Sor</button>}
    </div>
  </aside>;
}
