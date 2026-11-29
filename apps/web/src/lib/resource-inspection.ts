import type { ResourcePageProgress, ResourceProgressResponse } from "./resource-progress-ui";
import type { ResourceVideoLibraryResponse } from "../components/VideoPlayerDrawer";

export type ReadState<T> =
  | { status: "loading" | "error" | "identity-mismatch"; data?: never }
  | { status: "ready"; data: T };
export interface InspectionScope { userId: string; profileId: string; resourceId: string }
export class InspectionIdentityError extends Error {}
const object = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === "object");
const nonnegative = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;
const timestamp = (value: unknown) => value === null || (typeof value === "string" && Number.isFinite(Date.parse(value)));
function resourceIdentity(value: unknown, resourceId: string) {
  if (!object(value) || !object(value.resource) || value.resource.id !== resourceId) throw new InspectionIdentityError("Resource mismatch");
}
export function inspectPageResponse(value: unknown, resourceId: string): ResourcePageProgress | null {
  resourceIdentity(value, resourceId);
  const progress = (value as ResourceProgressResponse).progress;
  if (progress === null) return null;
  if (!progress || progress.resourceId !== resourceId) throw new InspectionIdentityError("Progress mismatch");
  if (!Number.isSafeInteger(progress.currentPage) || !Number.isSafeInteger(progress.totalPages) || progress.totalPages < 1 || progress.currentPage < 0 || progress.currentPage > progress.totalPages || !timestamp(progress.updatedAt) || !timestamp(progress.createdAt)) throw new Error("Invalid page record");
  return progress;
}
export function inspectCatalogResponse(value: unknown, resourceId: string): ResourceVideoLibraryResponse {
  resourceIdentity(value, resourceId);
  const catalog = value as ResourceVideoLibraryResponse;
  if (!Array.isArray(catalog.playlists)) throw new Error("Invalid catalog");
  const playlistIds = new Set<string>();
  const videoIds = new Set<string>();
  for (const playlist of catalog.playlists) {
    if (!playlist || typeof playlist.id !== "string" || !playlist.id || playlistIds.has(playlist.id) || !Number.isSafeInteger(playlist.videoCount) || playlist.videoCount < 0 || !Array.isArray(playlist.videos)) throw new Error("Invalid playlist");
    if ((playlist.title !== null && typeof playlist.title !== "string") || typeof playlist.youtubePlaylistId !== "string" || typeof playlist.sourceUrl !== "string" || !nonnegative(playlist.totalDurationSeconds) || !timestamp(playlist.lastSyncedAt)) throw new Error("Invalid playlist metadata");
    playlistIds.add(playlist.id);
    for (const video of playlist.videos) {
      if (!video || typeof video.id !== "string" || !video.id || videoIds.has(video.id) || typeof video.title !== "string" || !Number.isSafeInteger(video.position) || video.position < 0 || !nonnegative(video.durationSeconds)) throw new Error("Invalid video");
      videoIds.add(video.id);
      const p = video.progress;
      if (p === null) continue;
      if (!p || p.youtubePlaylistVideoId !== video.id) throw new InspectionIdentityError("Video progress mismatch");
      if (!nonnegative(p.watchedSeconds) || !nonnegative(p.lastPositionSeconds) || typeof p.completed !== "boolean" || !timestamp(p.updatedAt) || !timestamp(p.createdAt) || !timestamp(p.completedAt)) throw new Error("Invalid video record");
    }
  }
  return catalog;
}
export function sameInspectionScope(a: InspectionScope, b: InspectionScope) {
  return a.userId === b.userId && a.profileId === b.profileId && a.resourceId === b.resourceId;
}
