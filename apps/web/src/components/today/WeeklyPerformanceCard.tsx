import { Link } from "react-router-dom";
import { useWeeklyStudyView } from "../../hooks/useWeeklyStudyView";
import { compareWeeklyActuals, performanceMinutes, previousPerformanceWeek, weeklyActuals } from "../../lib/weekly-performance";
import type { WeeklyStudyView } from "../../lib/weekly-study-view";

function WeekComparison({ current, week }: { current: WeeklyStudyView; week: string }) {
  const previous = useWeeklyStudyView(week);
  if (previous.loading) return <p className="hybrid-week-unavailable" role="status">Geçen hafta yükleniyor…</p>;
  const comparison = !previous.error && compareWeeklyActuals(current, previous.data);
  if (!comparison) return <p className="hybrid-week-unavailable">Geçen haftayla karşılaştırma için doğrulanmış veri yok.</p>;
  return <>
    <div className="hybrid-week-comparison"><span>Geçen hafta <strong>{performanceMinutes(comparison.previous)}</strong></span><span className={`hybrid-week-delta ${comparison.delta < 0 ? "is-negative" : comparison.delta > 0 ? "is-positive" : "is-neutral"}`}><span aria-hidden="true">{comparison.delta > 0 ? "↗" : comparison.delta < 0 ? "↘" : "="}</span> {comparison.delta > 0 ? "+" : comparison.delta < 0 ? "−" : ""}{performanceMinutes(Math.abs(comparison.delta))}</span></div>
    <p className="hybrid-week-target">{comparison.toExceed ? <>Geçen haftayı geçmeye <strong>{performanceMinutes(comparison.toExceed)}</strong></> : <>Geçen haftanın toplamını aştın.</>}</p>
  </>;
}

export function WeeklyPerformanceCard() {
  const weekly = useWeeklyStudyView();
  const data = !weekly.error && !weekly.loading ? weekly.data : null;
  const actuals = data?.weekStart === data?.currentWeek ? weeklyActuals(data) : null;
  const previous = previousPerformanceWeek(data);
  const max = Math.max(1, ...(actuals?.days.map(day => day.minutes ?? 0) ?? []));
  return <section className="hybrid-week-card" aria-label="Haftalık performans" aria-busy={weekly.loading}>
    <header><h2>HAFTALIK PERFORMANS</h2><Link to="/progress" aria-label="Haftalık ilerlemeyi incele">↗</Link></header>
    <div className="hybrid-week-total"><strong>{weekly.loading ? "…" : actuals?.total == null ? "—" : performanceMinutes(actuals.total)}</strong><span>bu hafta gerçek çalışma</span></div>
    <div className="hybrid-week-context">
      {weekly.loading ? <p className="hybrid-week-unavailable" role="status">Çalışma kayıtları yükleniyor…</p> : !data || !actuals ? <div className="hybrid-week-unavailable"><p>Haftalık çalışma verisi alınamadı.</p><button type="button" onClick={() => void weekly.retry()}>Yenile</button></div> : <>
        {actuals.total == null && <p className="hybrid-week-unavailable">Toplam süre doğrulanamıyor; eksik kayıtlar var.</p>}
        {previous ? <WeekComparison key={`${data.profileId}:${data.weekStart}:${previous}`} current={data} week={previous} /> : <p className="hybrid-week-unavailable">Geçen hafta karşılaştırması için kayıt bulunmuyor.</p>}
        {actuals.total === 0 && <p className="hybrid-week-unavailable">Bu hafta henüz tamamlanmış çalışma yok.</p>}
      </>}
    </div>
    {data && actuals && <ol className="hybrid-week-bars" aria-label="Haftanın yedi günü — gerçek çalışma">{actuals.days.map(day => {
        const name = new Intl.DateTimeFormat("tr-TR", { weekday: "short", timeZone: "Europe/Istanbul" }).format(new Date(day.date + "T12:00:00+03:00"));
        const description = day.future ? "Gelecek gün" : day.minutes == null ? "Veri eksik" : performanceMinutes(day.minutes);
        return <li key={day.date} tabIndex={0} aria-label={`${name}: ${description}`} className={`${day.date === data.today ? "is-today" : ""} ${day.future ? "is-future" : ""} ${day.minutes == null ? "is-unknown" : ""}`}><span className="hybrid-bar-tip">{description}</span><div><i style={{ height: day.future || day.minutes == null || day.minutes === 0 ? "3px" : `${Math.max(8, day.minutes / max * 100)}%`, backgroundColor: !day.future && day.minutes != null && day.minutes > 0 ? `hsl(145 35% ${82-42*(day.minutes/max)}%)` : undefined }} /></div><small>{name}</small></li>;
      })}</ol>}
    <footer>Tamamlanmış oturumlar · {data && actuals ? `${data.weekStart.slice(8)}–${data.weekEnd.slice(8)} ${new Intl.DateTimeFormat("tr-TR", {month:"short",timeZone:"Europe/Istanbul"}).format(new Date(data.weekEnd + "T12:00:00+03:00"))}` : "Kayıtlı süreler"}</footer>
  </section>;
}
