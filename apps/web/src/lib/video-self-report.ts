import { readInspectionScope } from "./resource-inspection-api";
import type { InspectionScope } from "./resource-inspection";
import { supabase } from "./supabase";
import type { ResourceVideoLibraryResponse } from "../components/VideoPlayerDrawer";
import type { RoadmapTask } from "./roadmap";
import { taskMaterialResourceId } from "./today-material-actions";

export type VideoReportStatus = "completed" | "partial" | "withdrawn";
export interface VideoSelfReport {
  exam_profile_id: string; resource_id: string; playlist_id: string; catalog_video_id: string;
  youtube_video_id: string; operation_id: string; revision: number;
  status: VideoReportStatus; position_seconds: number | null; reported_at: string;
}
export type ReportVideo = ResourceVideoLibraryResponse["playlists"][number]["videos"][number] & { playlistId: string };
export type FocusVideoReportTarget = { resourceId: string; videoId: string | null };

export function focusVideoReportTarget(task?: RoadmapTask | null): FocusVideoReportTarget | null {
  if (!task) return null;
  if (task.material_scope?.kind === "full_video") return {
    resourceId: task.material_scope.resourceId, videoId: task.material_scope.youtubePlaylistVideoId,
  };
  if (task.material_scope?.kind === "page_range" || task.work_mode !== "video") return null;
  const resourceId = taskMaterialResourceId(task);
  return resourceId ? { resourceId, videoId: null } : null;
}

export function reportCatalog(catalog: ResourceVideoLibraryResponse): ReportVideo[] {
  return catalog.playlists.flatMap(playlist =>
    [...playlist.videos].sort((a, b) => a.position - b.position).map(video => ({ ...video, playlistId: playlist.id }))
  );
}

export function youtubeResumeUrl(videoId: string, position?: number | null): string | null {
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) return null;
  const url = new URL("https://www.youtube.com/watch");
  url.searchParams.set("v", videoId);
  if (position && Number.isSafeInteger(position) && position > 0) url.searchParams.set("t", `${position}s`);
  return url.href;
}

export function reportedPosition(minutes: string, seconds: string, duration: number): number | null {
  if (!/^\d+$/.test(minutes) || !/^\d+$/.test(seconds) || Number(seconds) > 59) return null;
  const value = Number(minutes) * 60 + Number(seconds);
  return Number.isSafeInteger(value) && duration > 0 && value <= duration ? value : null;
}

function decodeReport(value: unknown, scope: InspectionScope): VideoSelfReport {
  const r = value as VideoSelfReport | null;
  if (!r || r.resource_id !== scope.resourceId || r.exam_profile_id !== scope.profileId
    || !r.playlist_id || !r.catalog_video_id || !r.youtube_video_id || !r.operation_id
    || !Number.isSafeInteger(r.revision) || r.revision < 1
    || !["completed", "partial", "withdrawn"].includes(r.status)
    || (r.status === "partial"
      ? typeof r.position_seconds !== "number" || !Number.isSafeInteger(r.position_seconds) || r.position_seconds < 0
      : r.position_seconds !== null)
    || !Number.isFinite(Date.parse(r.reported_at))) throw new Error("VIDEO_REPORT_WRONG_RESPONSE");
  return r;
}

export async function readVideoSelfReports(resourceId: string, userId: string, expectedProfile?: string) {
  const scope = await readInspectionScope(resourceId, userId);
  if (expectedProfile && scope.profileId !== expectedProfile) throw new Error("VIDEO_REPORT_SCOPE");
  const { data, error } = await supabase.rpc("list_video_self_reports", {
    p_profile: scope.profileId, p_resource: scope.resourceId,
  });
  if (error) throw error;
  const after = await readInspectionScope(resourceId, userId);
  if (after.profileId !== scope.profileId) throw new Error("VIDEO_REPORT_SCOPE");
  if (!Array.isArray(data)) throw new Error("VIDEO_REPORT_WRONG_RESPONSE");
  return { scope, reports: data.map(value => decodeReport(value, scope)) };
}

export async function saveVideoSelfReport(scope: InspectionScope, video: ReportVideo, input: {
  sessionId: string | null; operationId: string; revision: number; status: VideoReportStatus; position: number | null;
}) {
  const current = await readInspectionScope(scope.resourceId, scope.userId);
  if (current.profileId !== scope.profileId) throw new Error("VIDEO_REPORT_SCOPE");
  const { data, error } = await supabase.rpc("save_video_self_report", {
    p_profile: scope.profileId, p_resource: scope.resourceId, p_playlist: video.playlistId, p_video: video.id,
    p_youtube_id: video.youtubeVideoId, p_duration: video.durationSeconds, p_session: input.sessionId,
    p_operation: input.operationId, p_revision: input.revision, p_status: input.status, p_position: input.position,
  });
  if (error) throw error;
  const receipt = decodeReport(data, scope);
  if (receipt.operation_id !== input.operationId || receipt.catalog_video_id !== video.id
    || receipt.playlist_id !== video.playlistId || receipt.youtube_video_id !== video.youtubeVideoId
    || receipt.revision !== input.revision + 1 || receipt.status !== input.status
    || receipt.position_seconds !== input.position) throw new Error("VIDEO_REPORT_WRONG_RESPONSE");
  return receipt;
}
