import { useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { useProgressInsights } from "../hooks/useProgressInsights";
import {
  formatProgressMinutes as duration, progressDayLabel, progressForecast, progressMonthLabel, progressMonthOptions, progressPeriod, progressToday,
  type PaceMultiplier, type ProgressPeriod, type TopicProjection,
} from "../lib/progress-insights";

type History = NonNullable<ReturnType<typeof useProgressInsights>["history"]>;
type Period = ReturnType<typeof progressPeriod>;
const periods: { id: ProgressPeriod; label: string }[] = [
  { id: "week", label: "Bu hafta" }, { id: "previous-week", label: "Geçen hafta" }, { id: "month", label: "Aylar" },
];
const paces: { value: PaceMultiplier; label: string }[] = [
  { value: 1, label: "Mevcut tempo" }, { value: 1.25, label: "%25 daha hızlı" }, { value: 1.5, label: "%50 daha hızlı" },
];
const deltaLabel = (minutes: number) => minutes === 0 ? "Aynı süre" : `${duration(Math.abs(minutes))} ${minutes > 0 ? "daha fazla" : "daha az"}`;
const dayRange = (start: string, end: string) => start === end ? progressDayLabel(start) : `${progressDayLabel(start, true)} – ${progressDayLabel(end, true)}`;

export function ProgressInsights() {
  const { user } = useAuth();
  const result = useProgressInsights(user?.id);
  const today = result.today ?? progressToday(new Date());
  const [period, setPeriod] = useState<ProgressPeriod>("week");
  const [chosenMonth, setChosenMonth] = useState<string | null>(null);
  return <>
    {result.noProfile ? <section className="pi-panel pi-empty-state"><h2>Çalışma profilin hazır olduğunda ilerlemen burada görünecek.</h2><Link to="/onboarding">Çalışma profilini aç</Link></section> : <>
      {result.history ? <StudyHistory history={result.history} today={today} period={period} onPeriod={setPeriod}
        month={chosenMonth ?? today.slice(0, 7)} onMonth={setChosenMonth} /> : result.historyError
        ? <section className="pi-panel pi-empty-state" role="alert"><h2>Çalışma kayıtları alınamadı.</h2><button type="button" className="pi-button" onClick={result.retry}>Yeniden dene</button></section>
        : <p className="pi-panel pi-loading" role="status">Çalışma kayıtları yükleniyor…</p>}
      {result.projection ? <PacePreview projection={result.projection} today={today} examDate={result.examDate ?? null} /> : result.projectionError
        ? <section className="pi-panel pi-empty-state" role="alert"><h2>Tempo tahmini alınamadı.</h2><button type="button" className="pi-button" onClick={result.retry}>Yeniden dene</button></section>
        : <p className="pi-panel pi-loading" role="status">Konu ilerlemesi yükleniyor…</p>}
    </>}
  </>;
}

function StudyHistory({ history, today, period, onPeriod, month, onMonth }: {
  history: History; today: string; period: ProgressPeriod; onPeriod: (value: ProgressPeriod) => void;
  month: string; onMonth: (value: string) => void;
}) {
  const currentMonth = today.slice(0, 7);
  const thisWeek = progressPeriod(history, today, "week", currentMonth);
  const lastWeek = progressPeriod(history, today, "previous-week", currentMonth);
  const thisMonth = progressPeriod(history, today, "month", currentMonth);
  const range = period === "week" ? thisWeek : period === "previous-week" ? lastWeek : progressPeriod(history, today, "month", month);
  const previousLabel = period === "month" ? "Önceki ay" : "Önceki hafta";
  const canCompare = history.incomplete === 0 && range.past.count > 0;

  return <>
    <section className="pi-hero" aria-labelledby="pi-total">
      <div className="pi-hero-total">
        <h2 id="pi-total">Bugüne kadar</h2>
        <strong>{duration(history.minutes)}</strong>
        <p>{history.count} çalışma oturumu · {history.days} farklı gün</p>
      </div>
      <dl className="pi-hero-periods">
        <div><dt>Bu hafta</dt><dd>{duration(thisWeek.minutes)}</dd></div>
        <div><dt>Geçen hafta</dt><dd>{duration(lastWeek.minutes)}</dd></div>
        <div><dt>{progressMonthLabel(currentMonth).split(" ")[0]}</dt><dd>{duration(thisMonth.minutes)}</dd></div>
      </dl>
    </section>
    {history.longSessions.length > 0 && <details className="pi-secondary pi-history-review">
      <summary>{history.longSessions.length} uzun oturum toplam süreye dahil</summary>
      <div>
        <p>Tek oturumda 4 saat ve üzeri kaydedilen süreler</p>
        <ul>{history.longSessions.map((session, index) => <li key={index}>
          <span>{progressDayLabel(session.day)} {session.day.slice(0, 4)} · {session.subjectName}</span><strong>{duration(session.minutes)}</strong>
        </li>)}</ul>
        <p>Bu oturumlar hariç <strong>{duration(history.minutes - history.longSessions.reduce((sum, session) => sum + session.minutes, 0))}</strong></p>
      </div>
    </details>}
    {history.incomplete > 0 && <p className="pi-record-note" role="status">{history.incomplete} oturumun tarih veya süre bilgisi eksik. Yalnız doğrulanabilen süreler gösteriliyor.</p>}
    <div className="pi-analysis">
      <section className="pi-panel pi-trend" aria-labelledby="pi-trend-title">
        <header className="pi-panel-head">
          <h2 id="pi-trend-title">Çalışma temposu</h2>
          <div className="pi-segments" role="group" aria-label="Karşılaştırma dönemi">
            {periods.map(item => <button key={item.id} type="button" aria-pressed={period === item.id} onClick={() => onPeriod(item.id)}>{item.label}</button>)}
          </div>
        </header>
        <div className="pi-period-meta">
          {period === "month" ? <label className="pi-month-field"><span>Ay seç</span>
            <select value={month} onChange={event => onMonth(event.target.value)}>
              {progressMonthOptions(history, today).map(value => <option key={value} value={value}>{progressMonthLabel(value)}</option>)}
            </select>
          </label> : <span>{range.label}</span>}
          {canCompare && <span className={`pi-delta${range.minutes > range.past.minutes ? " is-higher" : ""}`}>{deltaLabel(range.minutes - range.past.minutes)}</span>}
        </div>
        <TrendBars key={`${period}/${month}/${today}`} range={range} previousLabel={previousLabel} monthly={period === "month"} />
        <p className="pi-compare-note">
          {range.partial ? `Aynı gün aralığı karşılaştırılıyor · ${dayRange(range.compareStart, range.compareEnd)}` :
            `${previousLabel} · ${dayRange(range.compareStart, range.compareEnd)}`}
          {!range.past.count && <> · Önceki dönemde kayıt yok</>}
        </p>
      </section>
      <SubjectBreakdown range={range} canCompare={canCompare} />
    </div>
    <p className="pi-record-note">Bu profilde tamamlanan oturumlar, Türkiye saatiyle başladıkları güne yazılır.</p>
  </>;
}

function TrendBars({ range, previousLabel, monthly }: { range: Period; previousLabel: string; monthly: boolean }) {
  const buckets = range.buckets;
  const lastRecorded = buckets.reduce((latest, bucket, index) => (bucket.minutes ?? 0) > 0 ? index : latest, -1);
  const lastElapsed = buckets.reduce((latest, bucket, index) => bucket.minutes !== null ? index : latest, -1);
  const [selected, setSelected] = useState(Math.max(lastRecorded !== -1 ? lastRecorded : lastElapsed, 0));
  const active = buckets[selected] ?? buckets[0]!;
  const peak = Math.max(2, ...buckets.flatMap(bucket => [bucket.minutes ?? 0, bucket.previous ?? 0]));
  const halfStep = peak >= 60 ? 30 : peak >= 10 ? 5 : 1;
  const ceiling = Math.ceil(peak / (halfStep * 2)) * halfStep * 2;
  const bar = (minutes: number | null, muted: boolean) => <span
    className={`pi-bar${muted ? " is-previous" : ""}${minutes === 0 ? " is-zero" : ""}`}
    style={{ "--pi-height": `${(minutes ?? 0) / ceiling * 100}%`, visibility: minutes === null ? "hidden" : undefined } as CSSProperties} />;

  return <figure className="pi-chart">
    <div className="pi-chart-summary">
      <strong>{duration(range.minutes)}</strong>
      <div className="pi-legend"><span>Seçili dönem</span><span>{previousLabel}{range.past.count > 0 && ` · ${duration(range.past.minutes)}`}</span></div>
    </div>
    {range.count === 0 && range.past.count === 0 ? <div className="pi-chart-empty">Bu dönemlerde kayıtlı çalışma yok.</div> :
      <div className="pi-chart-plot">
        <div className="pi-chart-scale" aria-hidden="true"><span>{duration(ceiling)}</span><span>{duration(ceiling / 2)}</span><span>0</span></div>
        <div className="pi-chart-columns" style={{ "--pi-buckets": buckets.length } as CSSProperties}>
          {buckets.map((bucket, index) => <button key={bucket.label} type="button" aria-pressed={index === selected}
            aria-label={`${bucket.labelFull}, seçili dönem ${bucket.minutes === null ? "gün henüz gelmedi veya aralık dışında" : duration(bucket.minutes)}, ${previousLabel.toLocaleLowerCase("tr")} ${bucket.previous === null ? "karşılaştırma aralığı dışında" : duration(bucket.previous)}`}
            onClick={() => setSelected(index)}>
            <span className="pi-bar-pair" aria-hidden="true">{bar(bucket.minutes, false)}{bar(bucket.previous, true)}</span>
            <span className="pi-chart-label">{bucket.label}</span>
          </button>)}
        </div>
      </div>}
    {range.count + range.past.count > 0 && <figcaption className="pi-chart-focus" aria-live="polite">
      <b>{active.labelFull}</b>
      <span>Seçili dönem <strong>{active.minutes == null ? "—" : duration(active.minutes)}</strong></span>
      <span>{previousLabel} <strong>{active.previous == null ? "—" : duration(active.previous)}</strong></span>
    </figcaption>}
    {monthly && range.count + range.past.count > 0 && <p className="pi-bucket-note">Sütunlar ayın gün aralıklarını gösterir.</p>}
  </figure>;
}

function SubjectBreakdown({ range, canCompare }: { range: Period; canCompare: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const main = range.subjects.find(subject => subject.minutes > 0);
  const shown = expanded ? range.subjects : range.subjects.slice(0, 5);
  const max = main?.minutes ?? 1;
  return <section className="pi-panel pi-subjects" aria-labelledby="pi-subject-title">
    <header className="pi-panel-head"><h2 id="pi-subject-title">Derslere ayrılan süre</h2><span>{range.subjects.filter(subject => subject.id && subject.minutes > 0).length} ders</span></header>
    {shown.length === 0 ? <p className="pi-section-empty">Bu dönem için ders dağılımı yok.</p> :
      <ul className="pi-subject-list">
        {shown.map(subject => <li key={subject.id ?? "unassigned"}>
          <div><b>{subject.name}</b><strong>{duration(subject.minutes)}</strong></div>
          <div className="pi-subject-track" aria-hidden="true"><i style={{ width: `${subject.minutes / max * 100}%` }} /></div>
          {canCompare && subject.previous > 0 && <small>Önceki dönem {duration(subject.previous)}</small>}
        </li>)}
      </ul>}
    {range.subjects.length > 5 && <button type="button" className="pi-button" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>{expanded ? "Daha az göster" : "Tüm dersleri göster"}</button>}
    {main && <p className="pi-distribution-tip">En çok zaman <b>{main.name}</b> için ayrıldı. Dönem payı %{Math.round(main.minutes / range.minutes * 100)}.</p>}
  </section>;
}

function PacePreview({ projection, today, examDate }: { projection: TopicProjection; today: string; examDate: string | null }) {
  const [pace, setPace] = useState<PaceMultiplier>(1);
  const forecast = progressForecast(projection, today, examDate, pace);
  const complete = forecast?.status === "complete";
  const hasPreview = Boolean(forecast?.finish);
  const headline = !forecast || forecast.status === "unknown" ? "Henüz tahmin için veri az" :
    complete ? "İlk konu turu tamamlandı" :
    forecast.status === "on-track" ? "İlk konu turu sınava yetişebilir" :
    forecast.status === "behind" ? "İlk konu turu sınav tarihini aşabilir" : "İlk konu turu için tahmini bitiş";

  return <section className="pi-panel pi-forecast" aria-labelledby="pi-forecast-title">
    <header className="pi-panel-head"><h2 id="pi-forecast-title">Bu tempoyla biter mi?</h2>
      {hasPreview && <div className="pi-segments" role="group" aria-label="Konu bitirme hızı senaryosu">
        {paces.map(item => <button key={item.value} type="button" aria-pressed={pace === item.value} onClick={() => setPace(item.value)}>{item.label}</button>)}
      </div>}
    </header>
    <div className={`pi-forecast-output${forecast?.status === "behind" ? " is-behind" : ""}`} aria-live="polite">
      <div className="pi-forecast-copy">
        <strong>{headline}</strong>
        {forecast?.finish ? <p><b>{progressDayLabel(forecast.finish)} {forecast.finish.slice(0, 4)}</b> · yaklaşık {forecast.weeks} hafta</p> :
          !complete && <p>Tahmin, konu tamamlama hızına dayanır. Birkaç haftalık ilerleme kaydedildiğinde burada görünür.</p>}
      </div>
      {forecast && <dl className="pi-topic-totals">
        <div><dt>Tamamlanan konu</dt><dd>{forecast.completed} / {forecast.total}</dd></div>
        <div><dt>Kalan konu</dt><dd>{forecast.remaining}</dd></div>
      </dl>}
    </div>
    {forecast?.finishAt !== null && forecast?.finish && <div className="pi-timeline">
      <div className="pi-timeline-track" aria-hidden="true">
        <i key={pace} style={{ "--pi-finish": `${forecast.finishAt}%` } as CSSProperties} />
        {forecast.examAt !== null && <span style={{ left: `${forecast.examAt}%` }} />}
      </div>
      <div className="pi-timeline-labels"><span>Bugün</span><span>Tahmini bitiş · {progressDayLabel(forecast.finish)}</span>{forecast.examDate && <span>Sınav · {progressDayLabel(forecast.examDate)}</span>}</div>
    </div>}
    {!hasPreview && forecast && <div className="pi-topic-track" role="progressbar" aria-label="Tamamlanan konular"
      aria-valuemin={0} aria-valuemax={forecast.total} aria-valuenow={forecast.completed}>
      <i style={{ "--pi-finish": `${forecast.completed / forecast.total * 100}%` } as CSSProperties} />
    </div>}
    {hasPreview && <p className="pi-forecast-note">Senaryolar, konu bitirme hızının seçtiğin oranda değiştiğini varsayar. Kayıtlı planı etkilemez.</p>}
    {forecast?.status === "behind" && <Link className="pi-week-link" to="/week">Haftalık planı gözden geçir ↗</Link>}
  </section>;
}
