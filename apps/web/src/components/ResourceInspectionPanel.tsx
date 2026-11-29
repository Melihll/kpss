// Shared inspector: read-only by default; isolated correction authority is supplied separately.
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useDialogAccessibility } from "../hooks/useDialogAccessibility";
import type { PlaylistItem, ResourceVideoLibraryResponse } from "./VideoPlayerDrawer";
import type { ResourceForecast } from "../lib/roadmap";
import { RESOURCE_TYPE_LABELS, isoToday } from "../lib/roadmap";
import type { ResourcePageProgress } from "../lib/resource-progress-ui";
import type { ReadState } from "../lib/resource-inspection";
import { catalogDuration, catalogMatchesResource, dateLabel, estimateVideoViewing, latestPartialRecord, pageDraftError, partialVideoRecords, timeLabel, videoState } from "../lib/resource-inspection-presentation";
import { reportForVideo, VideoReportRow } from "./VideoSelfReport";
import { reportCatalog } from "../lib/video-self-report";
import type { useVideoSelfReports } from "../hooks/useVideoSelfReports";
interface PanelProps {
  resource: ResourceForecast;
  pageState: ReadState<ResourcePageProgress | null>;
  catalogState: ReadState<ResourceVideoLibraryResponse>;
  initialTab: "page" | "video" | "progress";
  onClose: () => void;
  demo?: boolean;
  subjectName?: string;
  subjectWeeklyMinutes?: number;
  children?: ReactNode;
  relationNotice?: ReactNode;
  onRetry?: () => void;
  overviewAction?: ReactNode;
  playlistAction?: ReactNode;
  playlistTopics?: readonly { name: string; playlistId: string | null }[];
  pageAction?: ReactNode;
  catalogAction?: (playlistId: string) => ReactNode;
  selfReports?: ReturnType<typeof useVideoSelfReports>;
}
type Tab = "overview" | "playlists" | "progress";
const tabs: [Tab, string][] = [["overview", "Genel bakış"], ["playlists", "Playlistler"], ["progress", "İlerleme"]];

export function ResourceInspectionPanel({ resource, pageState: loadedPageState, catalogState, initialTab, onClose, demo = false, subjectName, subjectWeeklyMinutes = 0, children, relationNotice, onRetry, overviewAction, playlistAction, playlistTopics, pageAction, catalogAction, selfReports }: PanelProps) {
  const [tab, setTab] = useState<Tab>(initialTab === "video" ? "playlists" : initialTab === "progress" ? "progress" : "overview");
  const managed = Boolean(playlistAction);
  const isVideo = resource.resourceType === "video_course";
  const pageState = loadedPageState;
  const pageProgress = pageState.status === "ready" ? pageState.data : null;
  const [draft, setDraft] = useState(false);
  const [page, setPage] = useState(pageProgress ? String(pageProgress.currentPage) : "");
  const [total, setTotal] = useState(pageProgress ? String(pageProgress.totalPages) : "");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [review, setReview] = useState(false);
  const [revealVideo, setRevealVideo] = useState<string | null>(null);
  useEffect(() => {
    if (loadedPageState.status === "ready") return;
    setDraft(false); setReview(false); setPage(""); setTotal(""); setNote(""); setError(null);
  }, [loadedPageState.status]);
  const tabButtons = useRef<Array<HTMLButtonElement | null>>([]);
  const reviewRef = useRef<HTMLElement>(null);
  const dialog = useDialogAccessibility<HTMLElement>(Boolean(resource), onClose);
  useEffect(() => { if (review) reviewRef.current?.focus({ preventScroll: true }); }, [review]);
  useEffect(() => {
    if (tab !== "playlists" || !revealVideo) return;
    const details = Array.from(dialog.current?.querySelectorAll<HTMLDetailsElement>("[data-video-id]") ?? []).find(item => item.dataset.videoId === revealVideo);
    if (details) {
      const list = details.closest<HTMLDetailsElement>(".rdi-video-list");
      if (list) list.open = true;
      details.open = true;
      details.querySelector<HTMLElement>("summary")?.focus({ preventScroll: true });
      details.scrollIntoView({ block: "nearest" });
    }
    setRevealVideo(null);
  }, [tab, revealVideo, dialog]);
  if (!resource) return null;
  const catalog = catalogState.status === "ready" ? catalogState.data : null;
  const verifiedCatalog = catalogMatchesResource(resource.resourceId, catalog);
  const catalogPlaylists = verifiedCatalog ? catalog!.playlists : [];
  const videos = catalogPlaylists.flatMap(playlist => playlist.videos);
  const recorded = videos.filter(video => video.progress !== null);
  const completed = recorded.filter(video => video.progress!.completed).length;
  const missing = videos.length - recorded.length;
  const partials = partialVideoRecords(catalogPlaylists);
  const latestPartial = latestPartialRecord(catalogPlaylists);
  const pageLabel = pageProgress ? `${pageProgress.currentPage}. sayfa / ${pageProgress.totalPages} sayfa` : "Konum kaydı bulunmuyor";
  const viewing = estimateVideoViewing(catalogPlaylists, selfReports?.data?.reports ?? [], subjectWeeklyMinutes, isoToday());
  const viewingPositionReady = !selfReports || Boolean(selfReports.data);
  const forecastLabel = (value: string) => new Intl.DateTimeFormat("tr-TR", { dateStyle: "long", timeZone: "Europe/Istanbul" }).format(new Date(value + "T12:00:00Z"));
  const forecast = resource.forecastFinishDate ?? (isVideo && viewingPositionReady ? viewing?.date : null);
  const noLinkedPlaylists = playlistTopics?.every(topic => !topic.playlistId) === true;
  const showVideo = isVideo || catalogPlaylists.length > 0 || playlistTopics?.some(topic => topic.playlistId) || !managed;
  const hasBookPosition = !isVideo || pageProgress !== null;

  function reviewDraft(event: FormEvent) {
    event.preventDefault();
    const problem = pageDraftError(page, total); setError(problem);
    if (!problem) setReview(true);
  }
  function readNotice(state: ReadState<unknown>, label: string) {
    if (state.status === "ready") return null;
    const title = state.status === "loading" ? label + " yükleniyor" : state.status === "identity-mismatch" ? "Kimlik uyuşmazlığı" : label + " alınamadı";
    return <div className="rdi-empty" role="status"><strong>{title}</strong>
      {state.status === "identity-mismatch" && <p>Bu kaynağa erişim doğrulanamadı.</p>}
      {state.status !== "loading" && onRetry && <button type="button" className="rdi-text-button" onClick={onRetry}>Yeniden yükle</button>}
    </div>;
  }
  function playlistNotice() {
    return readNotice(catalogState, "Playlist verisi") ?? relationNotice ?? (verifiedCatalog ? null : <div className="rdi-empty" role="status">
      <strong>{noLinkedPlaylists ? "Henüz playlist eklenmedi" : "İlişki durumu doğrulanamıyor"}</strong>
      {noLinkedPlaylists && playlistAction && <p>YouTube bağlantısını ekleyerek başlayabilirsin.</p>}
    </div>);
  }
  function playlistCard(playlist: PlaylistItem) {
    const topics = playlistTopics?.filter(topic => topic.playlistId === playlist.id);
    return <article className="rdi-playlist" key={playlist.id}>
      <header>
        <div>
          {!!topics?.length && <p className="rdi-kicker">{topics.map(topic => topic.name).join(" · ")}</p>}
          <h3>{playlist.title ?? "YouTube playlisti"}</h3>
          <small>{playlist.lastSyncedAt ? `${playlist.videoCount} video${playlist.totalDurationSeconds > 0 ? ` · ${catalogDuration(playlist.totalDurationSeconds)}` : ""}` : playlist.videos.length ? `${playlist.videos.length} kayıtlı video` : "Videolar henüz alınmadı"}</small>
        </div>
        {!demo && /^[A-Za-z0-9_-]{4,128}$/.test(playlist.youtubePlaylistId) && <a className="rdi-text-button" href={`https://www.youtube.com/playlist?list=${playlist.youtubePlaylistId}`} target="_blank" rel="noopener noreferrer" aria-label="Playlisti YouTube’da aç">YouTube ↗</a>}
      </header>
      {playlist.videos.length > 0 && <details className="rdi-disclosure rdi-video-list">
        <summary>Videoları göster</summary>
        {playlist.videoCount !== playlist.videos.length && <p className="rdi-caption rdi-catalog-mismatch">Video listesi eksik, bu yüzden eksiksiz ilerleme hesaplanamaz.</p>}
        <ol className="rdi-videos">{[...playlist.videos].sort((a, b) => a.position - b.position).map(video => {
          const reportVideo = { ...video, playlistId: playlist.id };
          const manual = reportForVideo(selfReports?.data?.reports ?? [], reportVideo);
          return <li key={video.id}>
          <details data-video-id={video.id}>
            <summary><span className="rdi-video-index">{String(video.position + 1).padStart(2, "0")}</span><span><strong>{video.title}</strong><small>{videoState(video.progress)}{manual?.status === "completed" ? " · Manuel: tamamlandı" : manual?.status === "partial" ? " · Manuel: yarıda kaldı" : ""}</small></span><span aria-hidden="true">⌄</span></summary>
            <dl className="rdi-video-record">
              {video.durationSeconds > 0 && <div><dt>Video süresi</dt><dd>{timeLabel(video.durationSeconds)}</dd></div>}
              {video.progress && <>
                <div><dt>Son kaydedilen konum</dt><dd>{timeLabel(video.progress.lastPositionSeconds)}</dd></div>
                <div><dt>Kayıtlı izlenme süresi</dt><dd>{timeLabel(video.progress.watchedSeconds)}</dd></div>
              </>}
              {demo && <div><dt>Kayıt kaynağı</dt><dd>Kayıt türü belirtilmemiş</dd></div>}
            </dl>
            {selfReports?.data && <VideoReportRow video={reportVideo} report={manual}
              scope={selfReports.data.scope} onReload={selfReports.reload} />}
          </details>
        </li>; })}</ol>
      </details>}
      {playlist.lastSyncedAt && !playlist.videos.length && <p className="rdi-caption rdi-catalog-mismatch">Bu playlistin aktif video listesi boş.</p>}
      {!playlist.lastSyncedAt && catalogAction?.(playlist.id)}
      <details className="rdi-disclosure rdi-playlist-settings">
        <summary>Playlist ayrıntıları</summary>
        {playlist.lastSyncedAt && catalogAction?.(playlist.id)}
        <dl className="rdi-metadata">
          <div><dt>List kimliği</dt><dd><code>{playlist.youtubePlaylistId}</code></dd></div>
          <div><dt>Playlist bağlantısı</dt><dd><code>{playlist.sourceUrl || "Bağlantı bilinmiyor"}</code></dd></div>
          <div><dt>Son güncelleme</dt><dd>{dateLabel(playlist.lastSyncedAt)}</dd></div>
        </dl>
      </details>
    </article>;
  }
  function manualSummary() {
    if (!selfReports) return null;
    if (selfReports.error) return <section className="rdi-section"><h3>Video bildirimlerin</h3><p>Bildirimler alınamadı.</p>
      <button type="button" className="rdi-text-button" onClick={selfReports.reload}>Yeniden yükle</button></section>;
    if (!selfReports.data || catalogState.status !== "ready") return <p className="rdi-caption" role="status">Video bildirimleri yükleniyor…</p>;
    const { reports, scope } = selfReports.data;
    const entries = reportCatalog(catalogState.data);
    const matches = reports.flatMap(report => {
      if (report.status === "withdrawn") return [];
      const video = entries.find(entry => reportForVideo([report], entry));
      return video ? [{ video, report }] : [];
    });
    const recent = matches.find(entry => entry.report.status === "partial") ?? matches[0];
    const rest = matches.filter(entry => entry !== recent);
    const renderReport = ({ video, report }: typeof matches[number]) => <div className="rdi-current-video" key={video.id}>
      <strong>{video.title}</strong>
      <VideoReportRow video={video} report={report} scope={scope} onReload={selfReports.reload} />
    </div>;
    return <section className="rdi-section">
      <h3>Video konumu</h3>
      {recent ? renderReport(recent) : latestPartial ? <>
        <p>{latestPartial.video.title} · {timeLabel(latestPartial.video.progress?.lastPositionSeconds)}</p>
        <button type="button" className="rdi-text-button" onClick={() => { setRevealVideo(latestPartial.video.id); setTab("playlists"); }}>Kaydı aç</button>
      </> : <p>Henüz video konumu bildirmedin.</p>}
      {rest.length > 0 && <details className="rdi-disclosure rdi-other-reports">
        <summary>Diğer video kayıtları ({rest.length})</summary>
        {rest.map(renderReport)}
      </details>}
    </section>;
  }

  return createPortal(<>
    <button className="resource-detail-backdrop resources-library-backdrop" aria-label="Kaynak incelemesini kapat" onClick={onClose} />
    <aside ref={dialog} className="resource-detail-drawer resources-library-detail rdi-inspector" tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="rdi-title">
      <header className="resource-detail-header">
        <div>
          {demo && <b className="rdi-demo-tag">DEMO</b>}
          <h2 id="rdi-title">{resource.resourceName}</h2>
          <small className="rdi-source-line">{[subjectName, resource.publisher, RESOURCE_TYPE_LABELS[resource.resourceType ?? ""]].filter(Boolean).join(" · ")}</small>
        </div>
        <button type="button" aria-label="Kapat" onClick={onClose}>×</button>
      </header>
      <nav className="rdi-tabs" role="tablist" aria-label="Kaynak incelemesi">{tabs.map(([value, label], index) => <button key={value} ref={node => { tabButtons.current[index] = node; }} id={`rdi-tab-${value}`} role="tab" aria-selected={tab === value} aria-controls={`rdi-${value}`} tabIndex={tab === value ? 0 : -1} onClick={() => setTab(value)} onKeyDown={event => {
        let next = index;
        if (event.key === "Home") next = 0;
        else if (event.key === "End") next = tabs.length - 1;
        else if (event.key === "ArrowRight") next = Math.min(tabs.length - 1, index + 1);
        else if (event.key === "ArrowLeft") next = Math.max(0, index - 1);
        else return;
        event.preventDefault(); setTab(tabs[next]![0]); tabButtons.current[next]?.focus();
      }}>{managed ? value === "overview" ? "Özet" : value === "progress" ? "Kaldığım yer" : label : label}</button>)}</nav>
      <div className="resource-detail-body rdi-body">
        <section role="tabpanel" id={`rdi-${tab}`} aria-labelledby={`rdi-tab-${tab}`} className="rdi-content">
          {tab === "overview" && <>
            <div className="rdi-summary">
              {hasBookPosition && <section className="rdi-position">
                <span className="rdi-kicker">Kitapta kaldığın yer</span>
                {readNotice(pageState, "Sayfa konumu") ?? <strong>{pageLabel}</strong>}
                {demo && <p>Sayfa konumu, tamamlanan sayfa miktarını göstermez.</p>}
              </section>}
              {isVideo && <section className="rdi-position">
                <span className="rdi-kicker">Video süresi</span>
                {viewing ? <><strong>{catalogDuration(viewing.fullSeconds)}</strong><p>{viewing.videoCount} video{viewingPositionReady && ` · ${catalogDuration(viewing.remainingSeconds)} tahmini kalan`}</p></>
                  : playlistNotice() ?? <strong>Süre bilgisi eksik</strong>}
              </section>}
              <section className="rdi-estimate">
                <span className="rdi-kicker">Tahmini bitiş</span>
                <strong>{forecast ? forecastLabel(forecast) : "Henüz hesaplanamıyor"}</strong>
                {resource.forecastFinishDate ? <p>Ayrılan çalışma süresine göre</p> :
                  forecast ? <p>Haftada {subjectWeeklyMinutes} dk bu kaynağa ayrılırsa. İzleme hızı 1×.</p> :
                    <p>{!isVideo ? "Kaynağa çalışma planında süre ayrıldığında görünür." :
                      !viewing ? "Video süreleri hazır olduğunda hesaplanır." :
                      subjectWeeklyMinutes <= 0 ? "Bu derse haftalık süre ayrıldığında görünür." :
                      !viewingPositionReady ? "Video konumu doğrulandığında hesaplanır." : "Kalan video süresi yok."}</p>}
              </section>
            </div>
            {overviewAction}
            {showVideo && (!isVideo || videos.length > 0) && <details className="rdi-disclosure rdi-quick-video">
              <summary>Video kayıt özeti</summary>
              {playlistNotice() ?? (videos.length > 0 ? <>
                <dl className="rdi-quick-metrics">
                  <div><dt>Tamamlandı kaydı</dt><dd>{completed}</dd></div>
                  <div><dt>Kısmi kayıt</dt><dd>{partials.length}</dd></div>
                  <div><dt>Kayıt bulunmuyor</dt><dd>{missing}</dd></div>
                </dl>
                {latestPartial && <div className="rdi-latest-partial">
                  <strong>{latestPartial.video.title}</strong>
                  <button type="button" className="rdi-text-button" onClick={() => { setRevealVideo(latestPartial.video.id); setTab("playlists"); }}>Kayıt ayrıntısını incele →</button>
                </div>}
              </> : <p className="rdi-caption">Henüz video kaydı yok.</p>)}
            </details>}
          </>}
          {tab === "playlists" && <>{playlistAction}{playlistNotice() ?? catalogPlaylists.map(playlistCard)}</>}
          {tab === "progress" && <>
            {hasBookPosition && <section className="rdi-section">
              <span className="rdi-kicker">Kitapta kaldığın yer</span>
              {readNotice(pageState, "Sayfa konumu") ?? <h3>{pageLabel}</h3>}
              {pageAction}
            </section>}
            {managed && (isVideo || videos.length > 0) && (manualSummary() ?? playlistNotice() ?? <p className="rdi-empty">Henüz video konumu bildirmedin.</p>)}
            {!managed && <section className="rdi-section"><h3>Video kayıtları</h3>{playlistNotice() ?? (videos.length ? <>
              <dl className="rdi-source"><div><dt>Tamamlandı kaydı</dt><dd>{completed}</dd></div><div><dt>Kayıtlı video</dt><dd>{recorded.length} / {videos.length}</dd></div><div><dt>Durumu bilinmeyen</dt><dd>{missing}</dd></div></dl>
              {demo && <p className="rdi-caption">Kaynağı doğrulanamayan manuel bildirimler bu kayıtlara eklenmez.</p>}
            </> : <p className="rdi-caption">Henüz video kaydı yok.</p>)}</section>}
            {!playlistAction && <section className="rdi-correction"><h3>Sayfa konumu önizlemesi</h3><p className="rdi-caption">Yalnızca eski ve önerilen değeri karşılaştırır. Onay veya kayıt işlemi yapılmaz.</p>
              {!draft ? <button type="button" className="rdi-button" disabled={pageState.status !== "ready"} onClick={() => { setPage(pageProgress ? String(pageProgress.currentPage) : ""); setTotal(pageProgress ? String(pageProgress.totalPages) : ""); setDraft(true); }}>Düzeltme önizlemesi hazırla</button> : review ? <section className="rdi-review" ref={reviewRef} tabIndex={-1} aria-label="Düzeltme önizlemesi"><h4>Düzeltme önizlemesi</h4><dl><div><dt>Önceki kayıt</dt><dd>{pageLabel}</dd></div><div><dt>Önerilen yeni konum</dt><dd>{Number(page)}. sayfa / {Number(total)} sayfa</dd></div><div><dt>İnceleme notu · kaydedilmez</dt><dd>{note.trim() || "Eklenmedi"}</dd></div></dl><p>Bu bir önizlemedir; değişiklik kaydedilmedi. Kayıtlı konum {pageLabel} olarak kalır. Oturum, görev ve geçmiş kayıtlar değişmez.</p><div className="rdi-actions"><button type="button" className="rdi-button" onClick={() => setReview(false)}>Taslağa dön</button><button type="button" className="rdi-button" onClick={() => { setReview(false); setDraft(false); }}>Önizlemeyi kapat</button></div></section> : <form className="rdi-draft" onSubmit={reviewDraft}><label>Yeni sayfa konumu<input type="number" min="0" step="1" inputMode="numeric" value={page} onChange={e => setPage(e.target.value)} /></label><label>Toplam sayfa<input type="number" min="1" step="1" inputMode="numeric" value={total} onChange={e => setTotal(e.target.value)} /></label><label className="rdi-note">İnceleme notu · kaydedilmez<textarea value={note} onChange={e => setNote(e.target.value)} maxLength={300} /></label>{error && <p role="alert">{error}</p>}<div className="rdi-actions"><button type="button" className="rdi-button" onClick={() => { setDraft(false); setError(null); }}>Vazgeç</button><button type="submit" className="rdi-button rdi-primary">Önizlemeyi göster</button></div></form>}
            </section>}
          </>}
        </section>
        {children}
      </div>
    </aside>
  </>, document.body);
}
