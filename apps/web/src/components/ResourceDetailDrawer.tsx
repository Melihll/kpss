import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import type { ResourceForecast, TaskMaterialScope } from "../lib/roadmap";
import type { ResourcePageProgress } from "../lib/resource-progress-ui";
import { callAppApi } from "../lib/app-api";
import { summarizeResourceVideoProgress } from "../lib/resource-material-progress";
import { youtubeTimeLabel } from "../lib/youtube-player-progress";
import { useDialogAccessibility } from "../hooks/useDialogAccessibility";
import {
  ResourceProgressPanel,
} from "./ResourceProgressDrawer";
import {
  VideoPlayerPanel,
  type ResourceVideoLibraryResponse,
  type VideoProgress,
} from "./VideoPlayerDrawer";

export type ResourceDetailTab = "page" | "video";

interface ResourceDetailDrawerProps {
  readonly libraryPresentation?: boolean;
  readonly resource: ResourceForecast | null;
  readonly materialScope?: TaskMaterialScope | null;
  readonly pageProgress: ResourcePageProgress | null;
  readonly initialTab: ResourceDetailTab;
  readonly onClose: () => void;
  readonly onPageSaved: (progress: ResourcePageProgress) => void;
  readonly onMaterialProgressChanged?: () => void;
}

function updateVideoProgress(
  library: ResourceVideoLibraryResponse | null,
  progress: VideoProgress,
): ResourceVideoLibraryResponse | null {
  if (!library) return library;
  return {
    ...library,
    playlists: library.playlists.map((playlist) => ({
      ...playlist,
      videos: playlist.videos.map((video) => (
        video.id === progress.youtubePlaylistVideoId
          ? { ...video, progress }
          : video
      )),
    })),
  };
}

export function ResourceDetailDrawer({
  libraryPresentation = false,
  resource,
  materialScope = null,
  pageProgress,
  initialTab,
  onClose,
  onPageSaved,
  onMaterialProgressChanged,
}: ResourceDetailDrawerProps) {
  const [activeTab, setActiveTab] = useState<ResourceDetailTab>(initialTab);
  const [videoLibrary, setVideoLibrary] = useState<ResourceVideoLibraryResponse | null>(null);
  const [videoSummaryError, setVideoSummaryError] = useState(false);
  const [presentedScope, setPresentedScope] = useState<TaskMaterialScope | null>(materialScope);
  const dialogRef = useDialogAccessibility<HTMLElement>(Boolean(resource), onClose);

  useEffect(() => {
    if (!resource) return;
    setActiveTab(initialTab);
    setPresentedScope(materialScope);
  }, [initialTab, materialScope, resource?.resourceId]);

  useEffect(() => {
    if (!resource) {
      setVideoLibrary(null);
      setVideoSummaryError(false);
      return;
    }

    let cancelled = false;
    setVideoLibrary(null);
    setVideoSummaryError(false);

    void callAppApi<ResourceVideoLibraryResponse>(
      `/resources/${resource.resourceId}/youtube-videos`,
    )
      .then((payload) => {
        if (!cancelled) setVideoLibrary(payload);
      })
      .catch(() => {
        if (!cancelled) setVideoSummaryError(true);
      });

    return () => {
      cancelled = true;
    };
  }, [resource?.resourceId]);

  const videoSummary = useMemo(
    () => summarizeResourceVideoProgress(videoLibrary?.playlists ?? []),
    [videoLibrary],
  );

  if (!resource) return null;

  const scopeSummary = presentedScope?.kind === "page_range"
    ? {
        label: `Sayfa ${presentedScope.pageStart}–${presentedScope.pageEnd}`,
        progress: presentedScope.completed
          ? "Bu görev kapsamı tamamlandı"
          : presentedScope.completedThroughPage !== null && presentedScope.completedThroughPage >= presentedScope.pageStart
            ? `Sayfa ${Math.min(presentedScope.pageEnd, presentedScope.completedThroughPage)} seviyesine ulaşıldı`
            : "Bu görev için ayrılan sayfa aralığı",
      }
    : presentedScope?.kind === "full_video"
      ? {
          label: `Video ${presentedScope.position + 1} · ${presentedScope.title}`,
          progress: presentedScope.completed
            ? "Video tamamlandı"
            : `${Math.round(presentedScope.watchedSeconds / 60)} / ${Math.round(presentedScope.durationSeconds / 60)} dk izlendi`,
        }
      : null;

  const drawer = <>
    <button
      className={`resource-detail-backdrop ${libraryPresentation ? "resources-library-backdrop" : ""}`}
      type="button"
      aria-label="Kaynak detayını kapat"
      onClick={onClose}
    />
    <aside
      ref={dialogRef}
      tabIndex={-1}
      className={`resource-detail-drawer ${libraryPresentation ? "resources-library-detail" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="resource-detail-title"
    >
      <header className="resource-detail-header">
        <div>
          <span>Kaynak detayı</span>
          <h2 id="resource-detail-title">{resource.resourceName}</h2>
          <small>{libraryPresentation ? "Sayfa konumu ve video ilerlemesi" : "Sayfa ve video ilerlemesi tek yerde"}</small>
        </div>
        <button type="button" aria-label="Kapat" onClick={onClose}>×</button>
      </header>

      <nav className="resource-detail-tabs" role="tablist" aria-label="Materyal ilerlemesi">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "page"}
          className={activeTab === "page" ? "is-active" : ""}
          onClick={() => setActiveTab("page")}
        >
          <span>Sayfa</span>
          <strong>
            {pageProgress
              ? libraryPresentation ? `${pageProgress.currentPage}. sayfa` : `${pageProgress.currentPage} / ${pageProgress.totalPages}`
              : "Takip yok"}
          </strong>
          <small>{pageProgress ? libraryPresentation ? `${pageProgress.totalPages} sayfalık kaynak` : `%${pageProgress.progressPercent}` : libraryPresentation ? "Konum kaydı yok" : "Sayfa ilerlemesi"}</small>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "video"}
          className={activeTab === "video" ? "is-active" : ""}
          onClick={() => setActiveTab("video")}
        >
          <span>Video</span>
          <strong>
            {videoSummaryError
              ? "Alınamadı"
              : videoLibrary
                ? libraryPresentation && videoSummary.totalVideos === 0 ? "Video yok" : `${videoSummary.completedVideos} / ${videoSummary.totalVideos}`
                : "Yükleniyor…"}
          </strong>
          <small>
            {videoSummaryError
              ? "Tekrar deneyin"
              : videoLibrary
                ? libraryPresentation && videoSummary.totalVideos === 0 ? "Bağlı video bulunmuyor" : `%${videoSummary.progressPercent} · ${youtubeTimeLabel(videoSummary.watchedSeconds)} izlendi`
                : "Video ilerlemesi"}
          </small>
        </button>
      </nav>

      {scopeSummary && <section className="resource-detail-task-scope" aria-label="Görev kapsamı">
        <span>Bu görevde</span>
        <strong>{scopeSummary.label}</strong>
        <small>{scopeSummary.progress}</small>
      </section>}

      <div className="resource-detail-body">
        {activeTab === "page" ? (
          <section
            className="resource-detail-page"
            role="tabpanel"
            aria-label="Sayfa ilerlemesi"
          >
            <ResourceProgressPanel
              positionLabels={libraryPresentation}
              resource={resource}
              progress={pageProgress}
              onSaved={onPageSaved}
            />
          </section>
        ) : (
          <section
            className="resource-detail-video"
            role="tabpanel"
            aria-label="Video ilerlemesi"
          >
            <VideoPlayerPanel
              resource={resource}
              taskScope={materialScope ?? undefined}
              onProgressChanged={(progress) => {
                setVideoLibrary((current) => updateVideoProgress(current, progress));
                setPresentedScope((current) => current?.kind === "full_video" &&
                  current.youtubePlaylistVideoId === progress.youtubePlaylistVideoId
                  ? {
                      ...current,
                      watchedSeconds: progress.watchedSeconds,
                      completed: progress.completed,
                    }
                  : current);
                onMaterialProgressChanged?.();
              }}
            />
          </section>
        )}
      </div>
    </aside>
  </>;
  // Route entrance transforms can make fixed drawers relative to the page.
  // The library drawer belongs to the viewport; other entry points keep their presentation.
  return libraryPresentation ? createPortal(drawer, document.body) : drawer;
}
