import { useEffect, useRef, useState, type FormEvent } from "react";
import { useVideoSelfReports } from "../hooks/useVideoSelfReports";
import { AppApiError, callAppApi, FRIENDLY_API_ERRORS } from "../lib/app-api";
import { PageCheckpointError, pageCheckpointCommand, preparePageCheckpoint, savePageCheckpoint, type PageCheckpointCommand, type PreparedPageCheckpoint } from "../lib/book-page-checkpoint";
import { completeFocusTask, readFinishedFocusSession, requireFocusProfile, type FocusFinishScope } from "../lib/focus-finish";
import { validatePhysicalFinishBoundary, type PhysicalFinishCapture } from "../lib/physical-study-finish";
import { inspectCatalogResponse } from "../lib/resource-inspection";
import { readInspectionGroup, readInspectionScope } from "../lib/resource-inspection-api";
import { validateResourcePageForm, type ResourcePageProgress, type ResourceProgressResponse } from "../lib/resource-progress-ui";
import { studyTimerLabel } from "../lib/study-session-timer";
import { reportCatalog, reportedPosition, saveVideoSelfReport, type FocusVideoReportTarget, type ReportVideo } from "../lib/video-self-report";
import { ProductDialog } from "./ProductDialog";
import { Icon } from "./Icon";
import { SessionDurationReviewDialog } from "./SessionDurationReviewDialog";
import { reportForVideo } from "./VideoSelfReport";
import "./focus-finish.css";

export interface FocusFinishDraft {
  scope: FocusFinishScope;
  lesson: string;
  topic?: string;
  seconds: number;
  taskId?: string;
  requiresMaterialEvidence: boolean;
  capture?: PhysicalFinishCapture;
  page: string;
  video: FocusVideoReportTarget | null;
  bookResourceId?: string;
  resumeOnCancel: boolean;
}

type VideoStatus = "skip" | "completed" | "partial";
type VideoCommand = { video: ReportVideo; status: Exclude<VideoStatus, "skip">; position: number | null; operationId: string; revision: number };

type BookRequest = { shown: ResourcePageProgress | null; next: PageCheckpointCommand["next"] };

const SAVE_LABEL = "Kaydet ve Bugüne Dön";
const RETRY_VIDEO = ["VIDEO_REPORT_STALE", "VIDEO_REPORT_CATALOG_CHANGED", "VIDEO_REPORT_SCOPE"];

async function readBookPosition(resourceId: string, scope: FocusFinishScope) {
  const identity = await readInspectionScope(resourceId, scope.userId);
  const result = await callAppApi<ResourceProgressResponse>(`/resources/${resourceId}/progress`, { expectedUserId: scope.userId });
  if (identity.profileId !== scope.profileId || result.resource?.id !== resourceId || !('progress' in result)
    || (result.progress && (result.progress.resourceId !== resourceId || validateResourcePageForm(result.progress)))) {
    throw new AppApiError("FOCUS_PROFILE_CHANGED", "Kaynak profili doğrulanamadı.");
  }
  return result.progress;
}

export function FocusFinishDialog({ draft, onCancel, onSaved }: {
  draft: FocusFinishDraft;
  onCancel: () => Promise<void>;
  onSaved: (notice: string) => void;
}) {
  const { scope, video: target, capture, bookResourceId } = draft;
  const [complete, setComplete] = useState(false);
  const [status, setStatus] = useState<VideoStatus>("skip");
  const [selection, setSelection] = useState(target?.videoId ?? "");
  const [minutes, setMinutes] = useState("0");
  const [seconds, setSeconds] = useState("0");
  const [page, setPage] = useState(draft.page);
  const [bookOpen, setBookOpen] = useState(false);
  const [bookPage, setBookPage] = useState("");
  const [bookTotal, setBookTotal] = useState("");
  const [bookProgress, setBookProgress] = useState<ResourcePageProgress | null>();
  const [bookError, setBookError] = useState(false);
  const [bookReload, setBookReload] = useState(0);
  const [bookLocked, setBookLocked] = useState(false);
  const [verifiedMinutes, setVerifiedMinutes] = useState<number>();
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [finishSent, setFinishSent] = useState(false);
  const [videoLocked, setVideoLocked] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const finishAcknowledged = useRef(false);
  const discarded = useRef(false);
  const boundary = useRef<number | undefined>(undefined);
  const videoCommand = useRef<VideoCommand | null>(null);
  const videoSaved = useRef(false);
  const bookRequest = useRef<BookRequest | null>(null);
  const bookCommand = useRef<{ prepared: PreparedPageCheckpoint; command: PageCheckpointCommand | null } | null>(null);
  const bookSaved = useRef(false);
  const reports = useVideoSelfReports(status === "skip" ? undefined : target?.resourceId, scope.userId, scope.profileId);
  const [catalog, setCatalog] = useState<ReportVideo[]>();
  const [catalogError, setCatalogError] = useState(false);

  useEffect(() => {
    if (!bookResourceId) return;
    let live = true;
    setBookError(false);
    setBookProgress(undefined);
    void readBookPosition(bookResourceId, scope).then(
      progress => { if (live) setBookProgress(progress); },
      () => { if (live) setBookError(true); },
    );
    return () => { live = false; };
  }, [bookReload, bookResourceId, scope]);

  useEffect(() => {
    if (!target || !reports.data) return;
    let live = true;
    setCatalog(undefined);
    setCatalogError(false);
    void readInspectionGroup(target.resourceId, "youtube-videos", scope.userId).then(payload => {
      const videos = reportCatalog(inspectCatalogResponse(payload, target.resourceId))
        .filter(item => !target.videoId || item.id === target.videoId);
      if (live) setCatalog(videos);
    }).catch(() => { if (live) setCatalogError(true); });
    return () => { live = false; };
  }, [reports.data, scope.userId, target]);

  async function cancel() {
    if (pending.current || finishSent) return;
    pending.current = true;
    setBusy(true);
    try { await onCancel(); }
    catch { setError("Çalışmaya dönülemedi. Tekrar dene."); }
    finally { pending.current = false; setBusy(false); }
  }

  async function persist() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    let stage: "session" | "video" | "book" | "task" = "session";
    try {
      await requireFocusProfile(scope);
      if (!finishAcknowledged.current) {
        setFinishSent(true);
        await callAppApi(`/study-sessions/${scope.sessionId}/finish`, {
          method: "POST", expectedUserId: scope.userId,
          ...(boundary.current === undefined ? {} : { body: { completedThroughPage: boundary.current } }),
        });
        finishAcknowledged.current = true;
      }
      const actual = await readFinishedFocusSession(scope, discarded.current);
      setVerifiedMinutes(actual);
      if (actual === 0) {
        onSaved("Oturum süre eklenmeden kapatıldı.");
        return;
      }
      const command = videoCommand.current;
      if (target && command && !videoSaved.current) {
        stage = "video";
        setVideoLocked(true);
        await saveVideoSelfReport({ ...scope, resourceId: target.resourceId }, command.video, {
          sessionId: scope.sessionId, operationId: command.operationId, revision: command.revision,
          status: command.status, position: command.position,
        });
        videoSaved.current = true;
      }
      const position = bookRequest.current;
      if (bookResourceId && position && !bookSaved.current) {
        stage = "book";
        setBookLocked(true);
        await requireFocusProfile(scope);
        const current = await readBookPosition(bookResourceId, scope);
        if (current?.currentPage !== position.next.currentPage || current.totalPages !== position.next.totalPages) {
          if (!bookCommand.current) {
            const prepared = await preparePageCheckpoint(bookResourceId, position.shown, scope.userId);
            bookCommand.current = { prepared, command: pageCheckpointCommand(prepared, position.next) };
          }
          await savePageCheckpoint(bookCommand.current.prepared, position.next, bookCommand.current.command, scope.userId);
          const saved = await readBookPosition(bookResourceId, scope);
          if (saved?.currentPage !== position.next.currentPage || saved.totalPages !== position.next.totalPages) {
            throw new AppApiError("BOOK_STALE", "Kayıtlı konum değişti.");
          }
        }
        bookSaved.current = true;
      }
      if (complete && draft.taskId && !draft.requiresMaterialEvidence) {
        stage = "task";
        await requireFocusProfile(scope);
        await completeFocusTask(scope, draft.taskId);
      }
      const supplement = videoSaved.current ? " · Video bildirimi kaydedildi" : bookSaved.current ? " · Sayfa konumu kaydedildi" : "";
      onSaved(`${actual} dk çalışma kaydedildi${supplement}.`);
    } catch (caught) {
      if (stage === "session" && caught instanceof AppApiError && caught.code === "SESSION_DURATION_CONFIRMATION_REQUIRED") {
        setReview(true);
        return;
      }
      if (stage === "session" && !finishAcknowledged.current && caught instanceof AppApiError &&
          ["PHYSICAL_PAGE_BOUNDARY_REQUIRED", "PHYSICAL_PAGE_BOUNDARY_INVALID", "PHYSICAL_PROGRESS_REVERSAL"].includes(caught.code)) {
        setFinishSent(false);
      }
      if (stage === "video" && RETRY_VIDEO.includes((caught as { message?: string } | null)?.message ?? "")) {
        videoCommand.current = null;
        setVideoLocked(false);
        setCatalog(undefined);
        reports.reload();
        setError("Video kaydı değişti. Seçimini gözden geçir veya şimdilik bildirme.");
      } else if (stage === "video") {
        setError("Çalışma kaydedildi. Video bildirimi doğrulanamadı. Aynı bilgilerle tekrar dene.");
      } else if (stage === "book") {
        const reason = caught instanceof AppApiError ? caught.code : "";
        if (["BOOK_STALE", "BOOK_CORRECTION_INTENT_REQUIRED", "RESOURCE_PROGRESS_INVALID_CURRENT_PAGE", "RESOURCE_PROGRESS_INVALID_TOTAL_PAGES"].includes(reason)
          || (caught instanceof PageCheckpointError && caught.message.startsWith("Sayfa kaydı değişti"))) {
          bookCommand.current = null;
          setBookLocked(false);
          setBookReload(value => value + 1);
          setError("Çalışma kaydedildi. Güncel sayfa konumunu incele veya yeni sayfayı boş bırak.");
        } else setError("Çalışma kaydedildi. Sayfa konumu doğrulanamadı. Aynı bilgilerle tekrar dene.");
      } else if (stage === "task") {
        const reason = caught instanceof AppApiError ? FRIENDLY_API_ERRORS[caught.code] ?? caught.message : "Görev tamamlanamadı.";
        setError(`Çalışma kaydedildi. ${reason} Tekrar dene veya “Devam edeceğim”i seç.`);
      } else {
        setError(caught instanceof AppApiError && ["FOCUS_PROFILE_CHANGED", "FOCUS_FINISH_UNVERIFIED"].includes(caught.code)
          ? caught.message : "Çalışma kaydı doğrulanamadı. Seçimlerin duruyor. Tekrar dene.");
      }
    } finally { pending.current = false; setBusy(false); }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    if (capture && !finishSent) {
      const checked = validatePhysicalFinishBoundary(capture, page);
      if (!checked.ok) { setError("Geçerli bir son sayfa gir."); return; }
      boundary.current = checked.boundary;
    }
    if (!videoLocked) videoCommand.current = null;
    if (status !== "skip" && !videoCommand.current) {
      const selected = catalog?.find(video => video.id === selection);
      if (!selected || !reports.data) { setError("Bir video seç veya şimdilik bildirme."); return; }
      const position = status === "partial" ? reportedPosition(minutes, seconds, selected.durationSeconds) : null;
      if (status === "partial" && position === null) { setError("Video süresini ve saniye alanını kontrol et."); return; }
      videoCommand.current = { video: selected, status, position, operationId: crypto.randomUUID(),
        revision: reportForVideo(reports.data.reports, selected)?.revision ?? 0 };
    }
    if (!bookLocked) {
      bookRequest.current = null;
      if (bookOpen && bookPage.trim()) {
        if (bookProgress === undefined) { setError("Mevcut sayfa konumu doğrulanamadı."); return; }
        const next = { currentPage: Number(bookPage), totalPages: bookProgress?.totalPages ?? Number(bookTotal) };
        const invalid = validateResourcePageForm(next);
        if (invalid) { setError(invalid); return; }
        if (bookProgress && next.currentPage < bookProgress.currentPage) { setError("Yeni sayfa, kayıtlı konumdan önce olamaz."); return; }
        bookRequest.current = { shown: bookProgress, next };
      }
    }
    void persist();
  }

  return <>
    <ProductDialog open={!review} title="Çalışmanı bitir" onClose={() => void cancel()} closeDisabled={busy || finishSent} className="focus-finish-dialog">
      <form onSubmit={submit} aria-busy={busy}>
        <p className="focus-finish-lesson">{draft.lesson}{draft.topic && draft.topic !== draft.lesson ? ` · ${draft.topic}` : ""}</p>
        <div className="focus-finish-summary">
          <div><span>Gerçek çalışma süresi</span><strong aria-label={verifiedMinutes === undefined ? `${Math.floor(draft.seconds / 60)} dakika ${draft.seconds % 60} saniye` : undefined}>{verifiedMinutes === undefined ? studyTimerLabel(draft.seconds) : `${verifiedMinutes} dk`}</strong></div>
          <Icon name="timer" size={23} />
        </div>
        {draft.taskId && <fieldset disabled={busy}>
          <legend>Görev durumu</legend>
          <div className="focus-finish-options">
            <label><input type="radio" name="focus-task" checked={!complete} onChange={() => setComplete(false)} />Devam edeceğim</label>
            <label><input type="radio" name="focus-task" disabled={draft.requiresMaterialEvidence} checked={complete} onChange={() => setComplete(true)} />Görevi tamamladım</label>
          </div>
          {draft.requiresMaterialEvidence && <p>Bu görev kayıtlı materyal ilerlemesine göre tamamlanır.</p>}
        </fieldset>}
        {capture && <label className="focus-finish-field">Tamamlanan son sayfa
          <input type="number" inputMode="numeric" min={capture.startPageBoundary} max={capture.pageEnd}
            value={page} disabled={busy || finishSent} required onChange={event => setPage(event.target.value)} />
          <small>Çalışma aralığı {capture.pageStart}–{capture.pageEnd}</small>
        </label>}
        {target && <fieldset disabled={busy || videoLocked}>
          <legend>Video ilerlemesi</legend>
          <div className="focus-finish-options focus-finish-video-options">
            <label><input type="radio" name="focus-video" checked={status === "skip"} onChange={() => setStatus("skip")} />Bildirmiyorum</label>
            <label><input type="radio" name="focus-video" checked={status === "partial"} onChange={() => setStatus("partial")} />Yarım kaldı</label>
            <label><input type="radio" name="focus-video" checked={status === "completed"} onChange={() => setStatus("completed")} />Tamamladım</label>
          </div>
          {status !== "skip" && (reports.error || catalogError
            ? <p role="status">Videolar yüklenemedi. <button type="button" className="focus-finish-link" onClick={reports.reload}>Yenile</button></p>
            : !catalog ? <p role="status">Videolar yükleniyor…</p>
            : !catalog.length ? <p role="status">Bu kaynağa ait video bulunamadı.</p>
            : <label className="focus-finish-field">Video
              <select value={selection} required onChange={event => setSelection(event.target.value)}>
                <option value="">Video seç</option>
                {catalog.map(video => <option key={video.id} value={video.id}>{video.title}</option>)}
              </select>
            </label>)}
          {status === "partial" && <div className="focus-finish-position">
            <label className="focus-finish-field">Dakika<input type="number" name="minutes" inputMode="numeric" min="0" step="1" required value={minutes} onChange={event => setMinutes(event.target.value)} /></label>
            <label className="focus-finish-field">Saniye<input type="number" name="seconds" inputMode="numeric" min="0" max="59" step="1" required value={seconds} onChange={event => setSeconds(event.target.value)} /></label>
          </div>}
        </fieldset>}
        {bookResourceId && <details className="focus-finish-book" open={bookOpen} onToggle={event => setBookOpen(event.currentTarget.open)}>
          <summary>Kitapta kaldığın sayfa <small>{bookProgress ? `${bookProgress.currentPage}. sayfa` : "İsteğe bağlı"}</small></summary>
          {bookError ? <p role="status">Sayfa konumu alınamadı. <button type="button" className="focus-finish-link" onClick={() => setBookReload(value => value + 1)}>Yenile</button></p>
            : bookProgress === undefined ? <p role="status">Sayfa konumu yükleniyor…</p>
            : <fieldset disabled={busy || bookLocked}>
              <label className="focus-finish-field">Yeni sayfa<input type="number" min="0" step="1" inputMode="numeric" value={bookPage} onChange={event => setBookPage(event.target.value)} /></label>
              {!bookProgress && bookPage.trim() && <label className="focus-finish-field">Toplam sayfa<input type="number" min="1" step="1" inputMode="numeric" value={bookTotal} onChange={event => setBookTotal(event.target.value)} /></label>}
            </fieldset>}
        </details>}
        {error && <p className="focus-finish-error" role="alert">{error}</p>}
        <footer><button type="submit" className="focus-finish-save" disabled={busy}>{busy ? "Kaydediliyor…" : SAVE_LABEL}</button></footer>
      </form>
    </ProductDialog>
    {review && <SessionDurationReviewDialog sessionId={scope.sessionId} completedThroughPage={boundary.current}
      onClose={() => { setReview(false); setFinishSent(false); videoCommand.current = null; }}
      onSaved={actual => { discarded.current = actual === 0; finishAcknowledged.current = true; setReview(false); void persist(); }} />}
  </>;
}
