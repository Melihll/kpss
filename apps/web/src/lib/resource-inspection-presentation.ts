import type { PlaylistItem, ResourceVideoLibraryResponse, VideoProgress } from "../components/VideoPlayerDrawer";
import type { VideoSelfReport } from "./video-self-report";

export function catalogDuration(seconds: number) {
  const minutes = Math.ceil(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} sa ${minutes % 60} dk` : `${minutes} dk`;
}

/** A personal viewing estimate. It never writes evidence, time or Planner credit. */
export function estimateVideoViewing(playlists: readonly PlaylistItem[], reports: readonly VideoSelfReport[], weeklyMinutes: number, today: string) {
  if (!playlists.length || playlists.some(playlist => !playlist.lastSyncedAt || !playlist.videos.length || playlist.videoCount !== playlist.videos.length)) return null;
  const videos = new Map<string, { fullSeconds: number; remaining: number }>();
  const reportsByVideo = new Map(reports.map(report => [report.catalog_video_id, report]));
  for (const playlist of playlists) {
    for (const video of playlist.videos) {
      if (!video.youtubeVideoId || video.durationSeconds <= 0) return null;
      const row = reportsByVideo.get(video.id);
      const report = row?.playlist_id === playlist.id && row.youtube_video_id === video.youtubeVideoId ? row : undefined;
      const partial = report?.status === "partial" ? report.position_seconds ?? 0 : video.progress?.lastPositionSeconds ?? 0;
      const done = video.progress?.completed || report?.status === "completed";
      const remaining = done ? 0 : Math.max(0, video.durationSeconds - Math.min(partial, video.durationSeconds));
      const prior = videos.get(video.youtubeVideoId);
      videos.set(video.youtubeVideoId, { fullSeconds: Math.max(prior?.fullSeconds ?? 0, video.durationSeconds), remaining: Math.min(prior?.remaining ?? Infinity, remaining) });
    }
  }
  const remainingSeconds = [...videos.values()].reduce((sum, item) => sum + item.remaining, 0);
  const fullSeconds = [...videos.values()].reduce((sum, item) => sum + item.fullSeconds, 0);
  const weeks = weeklyMinutes > 0 && remainingSeconds > 0 ? Math.ceil(remainingSeconds / (weeklyMinutes * 60)) : 0;
  const date = new Date(today + "T12:00:00Z");
  if (weeks) date.setUTCDate(date.getUTCDate() + weeks * 7);
  return { fullSeconds, remainingSeconds, videoCount: videos.size, weeks, date: weeks && Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : null };
}
export function timeLabel(seconds: number | null | undefined) {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return "Bilinmiyor";
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}
export function dateLabel(value: string | null | undefined) {
  if (!value || !Number.isFinite(Date.parse(value))) return "Zaman bilgisi yok";
  return new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Istanbul" }).format(new Date(value));
}
export function videoState(progress: VideoProgress | null) {
  if (!progress) return "Kayıt bulunmuyor";
  if (progress.completed) return "Tamamlandı kaydı";
  return progress.watchedSeconds > 0 || progress.lastPositionSeconds > 0 ? "Kısmi kayıt" : "Kayıtlı süre: 0 sn";
}
/** A positive catalog result must belong to the requested resource.
 * An empty catalog response cannot prove that there is no relationship. */
export function catalogMatchesResource(resourceId: string, catalog: ResourceVideoLibraryResponse | null) {
  return Boolean(catalog && catalog.resource?.id === resourceId && Array.isArray(catalog.playlists) && catalog.playlists.length > 0 && catalog.playlists.every(playlist => typeof playlist.id === "string" && playlist.id.length > 0));
}
export function partialVideoRecords(playlists: readonly PlaylistItem[]) {
  return playlists.flatMap(playlist => playlist.videos.filter(video => video.progress && !video.progress.completed && (video.progress.watchedSeconds > 0 || video.progress.lastPositionSeconds > 0)).map(video => ({ playlist, video })));
}
/** updatedAt is record freshness, not proof of the last viewing event. */
export function latestPartialRecord(playlists: readonly PlaylistItem[]) {
  const partials = partialVideoRecords(playlists);
  if (!partials.length || partials.some(({ video }) => !video.progress?.updatedAt || !Number.isFinite(Date.parse(video.progress.updatedAt)))) return null;
  const sorted = [...partials].sort((a, b) => Date.parse(b.video.progress!.updatedAt!) - Date.parse(a.video.progress!.updatedAt!));
  if (sorted[1] && Date.parse(sorted[0]!.video.progress!.updatedAt!) === Date.parse(sorted[1].video.progress!.updatedAt!)) return null;
  return sorted[0] ?? null;
}
export function pageDraftError(page: string, total: string) {
  if (!/^\d+$/.test(page) || !/^\d+$/.test(total) || !Number.isSafeInteger(Number(page)) || !Number.isSafeInteger(Number(total)) || Number(total) < 1 || Number(page) > Number(total)) {
    return "Konum 0 ile toplam sayfa arasında, toplam sayfa en az 1 olan tam sayılar olmalı.";
  }
  return null;
}
