import { useEffect, useRef, useState } from "react";
import { callAppApi } from "../../lib/app-api";
import type { RoadmapResponse, RoadmapTask } from "../../lib/roadmap";
import type { ResourcePageProgress, ResourceProgressResponse } from "../../lib/resource-progress-ui";
import type { ResourceVideoLibraryResponse } from "../VideoPlayerDrawer";
import { taskMaterialResourceId } from "../../lib/today-material-actions";
import { assignedTopic, pagePositionLabel, resourceFinishEstimate, verifiedPagePosition, verifiedVideoSummary, videoProgressLabel, type AssignedTopicResponse, type StudyProgress } from "../../lib/today-study-details";
import { verifiedBookLocation } from "../../lib/book-location";
import { BookLocation } from "./BookLocation";
import { ForecastFinish } from "./ForecastFinish";
import { Icon } from "../Icon";
import "./main-study-card.css";
import "./study-card-depth.css";
import "./premium-study-card-v2.css";

interface Facts {
  key: string; loading: boolean; topic: string | null;
  page: ResourcePageProgress | null; video: ReturnType<typeof verifiedVideoSummary>;
  location: ReturnType<typeof verifiedBookLocation>;
}
const empty = (key: string, loading = true): Facts => ({ key, loading, topic: null, page: null, video: null, location: null });

export function TodayStudyDetails({ task, roadmap, manualPlan, today, visible, presentation = "refined", appearance = "accent", visual = "current" }: {
  task: RoadmapTask; roadmap: RoadmapResponse | null; manualPlan: boolean; today: string; visible: boolean;
  /** The previous presentation is used only by the synthetic comparison adapter. */
  presentation?: "previous" | "refined";
  appearance?: "soft" | "accent";
  /** Explicit synthetic visual candidate; not a permanent design selection. */
  visual?: "current" | "premium";
}) {
  const resourceId = taskMaterialResourceId(task);
  const topicId = task.curriculum_node_id;
  const key = `${task.id}|${resourceId ?? ""}|${topicId ?? ""}|${task.subject_id ?? ""}`;
  const [facts, setFacts] = useState(() => empty(key));
  const [revision, setRevision] = useState(0);
  const seenLocations = useRef(new Set<string>());
  const locationPositions = useRef(new Map<string, number>());
  const locationPages = useRef(new Map<string, number>());
  const seenForecasts = useRef(new Set<string>());
  useEffect(() => {
    const refresh = () => setRevision(value => value + 1);
    window.addEventListener("kpss:material-changed", refresh);
    window.addEventListener("kpss:execution-changed", refresh);
    return () => { window.removeEventListener("kpss:material-changed", refresh); window.removeEventListener("kpss:execution-changed", refresh); };
  }, []);
  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    setFacts(empty(key));
    // Existing GET contracts only. This component cannot save progress or plan work.
    void Promise.allSettled([
      topicId && task.subject_id ? callAppApi<AssignedTopicResponse>(`/topics/${topicId}/material-links`) : Promise.resolve(null),
      resourceId ? callAppApi<ResourceProgressResponse>(`/resources/${resourceId}/progress`) : Promise.resolve(null),
      resourceId ? callAppApi<ResourceVideoLibraryResponse>(`/resources/${resourceId}/youtube-videos`) : Promise.resolve(null),
    ]).then(([topic, pages, videos]) => {
      if (cancelled) return;
      setFacts({ key, loading: false,
        topic: assignedTopic(task, topic.status === "fulfilled" ? topic.value : null),
        page: resourceId && pages.status === "fulfilled" ? verifiedPagePosition(resourceId, pages.value) : null,
        location: resourceId && pages.status === "fulfilled" ? verifiedBookLocation(resourceId, pages.value) : null,
        video: resourceId && videos.status === "fulfilled" ? verifiedVideoSummary(resourceId, videos.value) : null,
      });
    });
    return () => { cancelled = true; };
  }, [key, visible, revision]);
  const current = facts.key === key ? facts : empty(key);
  const progress = [pagePositionLabel(current.page), videoProgressLabel(current.video)].filter((p): p is StudyProgress => p !== null);
  const estimate = current.loading ? null : resourceFinishEstimate({ task, roadmap, manualPlan, today, page: current.page, video: current.video });
  if (presentation === "previous") return <aside className="today-study-details" aria-label="Bu çalışmanın konuları ve kaynak bilgileri">
    <section><h3>İşlenecek konular</h3>{current.loading && topicId ? <p className="study-detail-empty" role="status">Konu bilgisi yükleniyor…</p> : current.topic ? <ul className="study-topic-list"><li>{current.topic}</li></ul> : <p className="study-detail-empty">{topicId ? "Konu bilgisi doğrulanamadı." : "Bu görev için konu belirtilmemiş."}</p>}</section>
    <section><h3>Kaynak ilerlemesi</h3>{current.loading ? <p className="study-detail-empty" role="status">İlerleme yükleniyor…</p> : progress.length ? <div className="study-progress-list">{progress.map(p => <div key={p.label}>
      <div className="study-progress-heading"><span>{p.label}</span><strong>{p.value}</strong></div>
      {p.percent !== null && <div className="study-progress-track" role="meter" aria-label={p.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={p.percent} aria-valuetext={`${p.value} · ${p.detail}`}><i style={{ width: `${p.percent}%` }} /></div>}
      <p>{p.detail}</p>
    </div>)}</div> : <p className="study-detail-empty">İlerleme henüz bilinmiyor.</p>}</section>
    <section><h3>Tahmini bitiş</h3>{estimate ? <><p className="study-estimate-date"><time dateTime={estimate.date}>{new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${estimate.date}T12:00:00Z`))}</time> civarı</p><p className="study-detail-note">Plan tahmini · bu ders için haftalık {estimate.weeklyMinutes} dk payına göre. Değişebilir.</p></> : <p className="study-estimate-date">Henüz hesaplanamıyor</p>}</section>
  </aside>;
  const video = videoProgressLabel(current.video);
  const book = task.resources?.resource_type === "book" || task.work_mode === "book" || current.location !== null;
  return <aside className={`today-study-details today-study-details--refined ${appearance === "accent" ? "today-study-details--accent" : ""} ${visual === "premium" ? "today-study-details--premium" : ""}`} aria-label="Bu çalışmanın konuları ve kaynak bilgileri">
    <section className="main-card-topics" aria-label="İşlenecek konular">{visual !== "premium" && <h3>İşlenecek konular</h3>}{current.loading && topicId ? <p className="study-detail-empty" role="status">Konu bilgisi yükleniyor…</p> : current.topic ? <ul className="study-topic-list"><li>{current.topic}</li></ul> : <p className="study-detail-empty">{topicId ? "Konu bilgisi doğrulanamadı." : "Bu görev için konu belirtilmemiş."}</p>}</section>
    <section className="main-card-position"><h3>{book ? "Kitapta kaldığın yer" : "Kaynak ilerlemesi"}</h3>{current.loading ? <p className="study-detail-empty" role="status">Kaynak bilgisi yükleniyor…</p> : <>
      {current.location && <BookLocation key={current.location.resourceId} location={current.location} seen={seenLocations} positions={locationPositions} pages={locationPages} animated={visual === "premium"} visible={visible} />}
      {video && <div className="study-progress-list"><div className="study-progress-heading"><span>{video.label}</span><strong>{video.value}</strong></div><div className="study-progress-track" role="meter" aria-label={video.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={video.percent!} aria-valuetext={`${video.value} · ${video.detail}`}><i style={{width:`${video.percent}%`}} /></div><p>{video.detail}</p></div>}
      {!current.location && !video && <p className="study-detail-empty">Kaydedilmiş konum henüz bilinmiyor.</p>}
    </>}</section>
    <section className={`main-card-estimate ${estimate ? "is-known" : "is-unavailable"}`}><h3>{visual === "premium" && <Icon name="calendar" size={15} />}Tahmini bitiş</h3>{estimate ? appearance === "accent" ? <ForecastFinish key={`${resourceId}:${estimate.date}`} resourceId={resourceId!} date={estimate.date} weeklyMinutes={estimate.weeklyMinutes} seen={seenForecasts} visible={visible} /> : <><p className="study-estimate-date"><time dateTime={estimate.date}>{new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${estimate.date}T12:00:00Z`))}</time> civarı</p><p className="study-detail-note">Plan tahmini · bu ders için haftalık {estimate.weeklyMinutes} dk payına göre. Değişebilir.</p></> : <p className="study-estimate-date">Henüz hesaplanamıyor</p>}</section>
  </aside>;
}
