import { useRef, useState, type FormEvent } from "react";
import { useAuth } from "../auth/AuthContext";
import { useVideoSelfReports } from "../hooks/useVideoSelfReports";
import type { InspectionScope } from "../lib/resource-inspection";
import { timeLabel } from "../lib/resource-inspection-presentation";
import {
  reportCatalog, reportedPosition, saveVideoSelfReport, youtubeResumeUrl,
  type ReportVideo, type VideoReportStatus, type VideoSelfReport,
} from "../lib/video-self-report";
import type { ResourceVideoLibraryResponse } from "./VideoPlayerDrawer";
import "./resource-inspection.css";

export function reportForVideo(reports: VideoSelfReport[], video: ReportVideo) {
  return reports.find(item => item.catalog_video_id === video.id && item.playlist_id === video.playlistId
    && item.youtube_video_id === video.youtubeVideoId);
}

export function VideoReportLink({ video, report }: { video: ReportVideo; report?: VideoSelfReport }) {
  const position = report?.status === "partial" && (report.position_seconds ?? Infinity) <= video.durationSeconds
    ? report.position_seconds : null;
  const url = youtubeResumeUrl(video.youtubeVideoId, position);
  return url && <a className="rdi-text-button" href={url} target="_blank" rel="noopener noreferrer">
    {position == null ? "YouTube’da aç ↗" : "YouTube’da kaldığın yerden aç ↗"}
  </a>;
}

export function FocusVideoLinks({ catalog, plannedVideoId }: {
  catalog: ResourceVideoLibraryResponse; plannedVideoId?: string;
}) {
  const userId = useAuth().user?.id;
  const { data } = useVideoSelfReports(catalog.resource.id, userId);
  const videos = reportCatalog(catalog);
  const planned = videos.find(video => video.id === plannedVideoId);
  const latest = data?.reports.find(report => report.status === "partial" && videos.some(video => reportForVideo([report], video)));
  const resumed = latest && videos.find(video => reportForVideo([latest], video));
  return <>
    {planned && <div className="focus-video-planned"><div><span className="focus-video-kicker">Planlanan video</span><strong>{planned.title}</strong></div>
      <VideoReportLink video={planned} report={reportForVideo(data?.reports ?? [], planned)} /></div>}
    {resumed && latest && resumed.id !== planned?.id && <div className="focus-video-planned"><div><span className="focus-video-kicker">Son bildirilen konum</span>
      <strong>{resumed.title} · {timeLabel(latest.position_seconds)}</strong></div><VideoReportLink video={resumed} report={latest} /></div>}
    {videos.length ? <details><summary>Video listesi · {videos.length} video</summary><ol>{videos.map(video => <li key={video.id}>
      <span>{video.title}</span><VideoReportLink video={video} report={reportForVideo(data?.reports ?? [], video)} />
    </li>)}</ol></details> : <p>Video kataloğu boş.</p>}
  </>;
}

function VideoReportEditor({ video, current, scope, sessionId = null, onSaved, onCancel, onReload }: {
  video: ReportVideo; current?: VideoSelfReport; scope: InspectionScope; sessionId?: string | null;
  onSaved: () => void; onCancel: () => void; onReload: () => void;
}) {
  const [status, setStatus] = useState<VideoReportStatus | "">(current?.status !== "withdrawn" ? current?.status ?? "" : "");
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef<{ identity: string; id: string } | null>(null);
  const sending = useRef(false);
  const savedPosition = current?.position_seconds;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current || stale || !status) return;
    const values = new FormData(event.currentTarget);
    const position = status === "partial"
      ? reportedPosition(String(values.get("minutes")), String(values.get("seconds")), video.durationSeconds) : null;
    if (status === "partial" && position === null) {
      setError("Son konum videonun süresini aşamaz. Saniye alanına 0–59 arasında bir sayı gir."); return;
    }
    const identity = JSON.stringify([video.id, current?.revision, status, position]);
    const operationId = pending.current?.identity === identity ? pending.current.id : crypto.randomUUID();
    pending.current = { identity, id: operationId };
    sending.current = true; setBusy(true); setError("");
    try {
      await saveVideoSelfReport(scope, video, { sessionId, operationId, revision: current?.revision ?? 0, status, position });
      onSaved();
    } catch (caught) {
      const code = (caught as { message?: string } | null)?.message;
      if (code === "VIDEO_REPORT_STALE" || code === "VIDEO_REPORT_CATALOG_CHANGED" || code === "VIDEO_REPORT_SCOPE") {
        setStale(true); setError("Video veya bildirim değişti. Kaydı yenileyip tekrar incele.");
      } else if (code === "VIDEO_REPORT_ACTIVE_SESSION" || code === "VIDEO_REPORT_SESSION_REQUIRED") {
        setError("Video bildirimi için bu kaynağa ait çalışmanın bitmiş olması gerekiyor.");
      } else setError("Video bildirimi doğrulanamadı. Aynı bilgilerle tekrar deneyebilirsin.");
    } finally { sending.current = false; setBusy(false); }
  }
  return <form className="rdi-draft video-report-editor" onSubmit={event => void submit(event)}>
    <label className="rdi-note">Video durumu<select required value={status} disabled={busy || stale}
      onChange={event => setStatus(event.target.value as VideoReportStatus | "")}>
      <option value="">Durum seç</option>
      <option value="completed">Videoyu tamamladım</option>
      <option value="partial" disabled={video.durationSeconds <= 0}>Yarıda kaldım</option>
      {current && current.status !== "withdrawn" && !sessionId && <option value="withdrawn">Kendi bildirimimi geri çek</option>}
    </select></label>
    {status === "partial" && <>
      <label>Dakika<input type="number" name="minutes" min="0" step="1" required disabled={busy || stale}
        defaultValue={savedPosition == null ? "" : Math.floor(savedPosition / 60)} /></label>
      <label>Saniye<input type="number" name="seconds" min="0" max="59" step="1" required disabled={busy || stale}
        defaultValue={savedPosition == null ? 0 : savedPosition % 60} /></label>
    </>}
    {error && <p role="alert">{error}</p>}
    <div className="rdi-actions">
      <button className="rdi-button" type="button" disabled={busy} onClick={onCancel}>{sessionId ? "Şimdilik atla" : "Vazgeç"}</button>
      {stale ? <button className="rdi-button" type="button" onClick={onReload}>Kaydı yenile</button> :
        <button className="rdi-button rdi-primary" type="submit" disabled={busy || !status}>{busy ? "Kaydediliyor…" : "Bildirimi kaydet"}</button>}
    </div>
  </form>;
}

export function VideoReportRow({ video, report, scope, onReload }: {
  video: ReportVideo; report?: VideoSelfReport; scope: InspectionScope; onReload: () => void;
}) {
  const [editing, setEditing] = useState(false);
  if (!report || report.status === "withdrawn") return null;
  return <div className="rdi-video-self-report">
    <strong>{report.status === "completed" ? "Tamamladığını bildirdin" : `Bildirilen son konum: ${timeLabel(report.position_seconds)}`}</strong>
    <div className="rdi-actions"><VideoReportLink video={video} report={report} />
      {!editing && <button type="button" className="rdi-text-button" onClick={() => setEditing(true)}>Bildirimi düzelt</button>}</div>
    {editing && <VideoReportEditor video={video} current={report} scope={scope} onCancel={() => setEditing(false)}
      onSaved={() => { setEditing(false); onReload(); }} onReload={onReload} />}
  </div>;
}
