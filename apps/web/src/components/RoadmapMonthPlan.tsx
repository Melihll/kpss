import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useRoadmapMonthTasks } from "../hooks/useRoadmapMonthTasks";
import { dateLabel, type MonthSummary, type RoadmapResponse } from "../lib/roadmap";
import { monthPlan, type MonthlyResource, type MonthlyTask } from "../lib/roadmap-month-plan";
import { Icon } from "./Icon";

const duration = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? `${hours} sa${rest ? ` ${rest} dk` : ""}` : `${minutes} dk`;
};

function ResourceCard({ resource, month }: { resource: MonthlyResource; month: string }) {
  const finishDate = resource.forecastFinishDate;
  const due = finishDate?.startsWith(month) ?? false;
  return <li className="rm-resource">
    <header><span>{resource.subjectName}</span><span className={`rm-status ${due ? "is-due" : ""}`}>{due ? "Bu ay bitmesi bekleniyor" : finishDate ? "Sonraki aya uzanıyor" : "Bitiş belirsiz"}</span></header>
    <h4>{resource.resourceName}</h4>
    <dl><div><dt>Kaynağın süre hedefi</dt><dd>{duration(resource.plannedMinutes)}</dd></div>
      <div><dt>Kaydedilen çalışma</dt><dd>{duration(resource.actualMinutes)}</dd></div>
      <div><dt>Tahmini bitiş</dt><dd>{finishDate ? <time dateTime={finishDate}>{dateLabel(finishDate)}</time> : "Hesaplanamadı"}</dd></div></dl>
  </li>;
}

const noTasks: MonthlyTask[] = [];
const noForecasts: NonNullable<RoadmapResponse["subjectForecasts"]> = [];

export function RoadmapMonthPlan({ month, roadmap }: { month: MonthSummary; roadmap: RoadmapResponse }) {
  const monthly = useRoadmapMonthTasks(month.month, roadmap.currentWeek?.plan?.exam_profile_id);
  const tasks = monthly.status === "ready" ? monthly.tasks : noTasks;
  const forecasts = roadmap.subjectForecasts ?? noForecasts;
  const model = useMemo(() => monthPlan(month.month, tasks, forecasts), [month.month, tasks, forecasts]);
  const [showResources, setShowResources] = useState(false);
  const [showTopics, setShowTopics] = useState(false);

  const { datedTopics, unmatched } = model;

  return <div className="rm-month-plan">
    <div className="rm-month-overview">
      <section className="rm-metric is-primary"><header><Icon name="timer" size={19} /><h3>Ayın süre hedefi</h3></header><strong>{duration(month.plannedMinutes)}</strong>
        <p>Takvim ve çalışma araları hesaba katılarak bu aya ayrılan tahmini süre.</p></section>
      <section className="rm-metric"><header><Icon name="calendar" size={19} /><h3>Kayıtlı çalışma planı</h3></header><strong>{model.scheduled.length ? duration(model.scheduledMinutes) : "—"}</strong>
        <p>{monthly.status === "loading" ? "Planlanan görevler yükleniyor…" : monthly.status === "error" ? "Bu ayın kayıtlı görevleri doğrulanamadı." : model.scheduled.length ? "Bu aya tarihlenen kayıtlı görevlerin toplam hedef süresi." : "Bu ay için tarihli bir çalışma bulunmuyor."}</p></section>
      <section className="rm-metric"><header><Icon name="target" size={19} /><h3>Ay sonu kontrolü</h3></header><strong>{model.due.length} kaynak</strong>
        <p>{model.due.length ? "Bitiş tahmini bu ay içinde olan kaynaklar. Süreç ilerledikçe tarih değişebilir." : "Bu ay için tahmini bitişi bulunan açık kaynak yok."}</p></section>
    </div>

    <section className="rm-topic-card" aria-labelledby="rm-topic-goals">
      <header><div><h3 id="rm-topic-goals">Ayın tarihli konu hedefleri</h3><p>Bu aya planlanan konular ve her konu için kayıtlı son çalışma günü.</p></div>
        {model.scheduled.length > 0 && <Link to="/week">Haftam’da incele <Icon name="arrow" size={15} /></Link>}</header>
      {monthly.status !== "ready" ? <p className="rm-note" role="status">{monthly.status === "loading" ? "Konu hedefleri doğrulanıyor…" : "Bu ayın konu hedefleri alınamadı."}</p> : datedTopics.length ? <ul className="rm-topics">
        {datedTopics.slice(0, showTopics ? undefined : 6).map(([id, topic]) => <li key={id}>
          <div><span>{topic.subject}</span><strong>{topic.title}</strong></div>
          <div className="rm-topic-deadline"><time dateTime={topic.date}>{dateLabel(topic.date)}</time><span>{topic.openTasks ? `${topic.openTasks} açık görev` : "Plan görevleri tamamlandı"}</span></div>
        </li>)}
      </ul> : <p className="rm-note">{unmatched ? "Konu adları doğrulanamadı." : "Bu ay için doğrulanmış, tarihli konu hedefi henüz yok. Kaynak tahminlerini aşağıda inceleyebilirsin."}</p>}
      {datedTopics.length > 6 && <button className="secondary-action" type="button" aria-expanded={showTopics} onClick={() => setShowTopics(value => !value)}>{showTopics ? "Daha az konu göster" : `Tüm konuları göster (${datedTopics.length})`}</button>}
      {unmatched > 0 && datedTopics.length > 0 && <p className="rm-note">Bazı konu adları doğrulanamadı.</p>}
    </section>

    <section className="rm-resources" aria-labelledby="rm-resource-goals">
      <header><h3 id="rm-resource-goals">Bu ayın kaynakları</h3><p>Süreler kaynağın tamamına ait. Bitiş tarihleri plan tahminidir.</p></header>
      {model.resources.length ? <ul className="rm-resource-grid">{model.resources.slice(0, showResources ? undefined : 6).map(resource => <ResourceCard key={resource.resourceId} resource={resource} month={month.month} />)}</ul>
        : <p className="rm-note">Bu aya denk gelen açık kaynak tahmini yok.</p>}
      {model.resources.length > 6 && <button className="secondary-action" type="button" aria-expanded={showResources} onClick={() => setShowResources(value => !value)}>{showResources ? "Daha az kaynak göster" : `Tüm kaynakları göster (${model.resources.length})`}</button>}
    </section>
  </div>;
}
