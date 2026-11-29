import type { RoadmapResponse, RoadmapTask } from "./roadmap";
import type { ResourcePageProgress, ResourceProgressResponse } from "./resource-progress-ui";
import type { ResourceVideoLibraryResponse } from "../components/VideoPlayerDrawer";
import { summarizeResourceVideoProgress } from "./resource-material-progress";
import { taskMaterialResourceId } from "./today-material-actions";

export interface AssignedTopicResponse { topic: { id: string; subjectId: string; name: string } }
export interface StudyProgress { percent: number | null; label: string; value: string; detail: string }
const numberLabel = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });
const nonnegative = (value: number) => Number.isFinite(value) && value >= 0;

/** A resource's topic links are not a task assignment. Only resolve the task's FK. */
export function assignedTopic(task: RoadmapTask, payload: AssignedTopicResponse | null): string | null {
  const topic = payload?.topic;
  return topic && task.curriculum_node_id && task.subject_id && topic.id === task.curriculum_node_id &&
    topic.subjectId === task.subject_id && typeof topic.name === "string" && topic.name.trim()
    ? topic.name.trim() : null;
}

export function verifiedPagePosition(resourceId: string, payload: ResourceProgressResponse | null): ResourcePageProgress | null {
  const p = payload?.progress;
  if (payload?.resource?.id !== resourceId || !p || p.resourceId !== resourceId ||
    !Number.isInteger(p.totalPages) || p.totalPages <= 0 || !Number.isInteger(p.currentPage) ||
    p.currentPage < 0 || p.currentPage > p.totalPages || !nonnegative(p.progressPercent) || p.progressPercent > 100 ||
    p.progressPercent !== Math.round(p.currentPage / p.totalPages * 100)) return null;
  return p;
}

/** currentPage is a saved position, not covered pages or completion evidence.
 * The endpoint's percent and completed flag are derived from that position only.
 */
export function pagePositionLabel(page: ResourcePageProgress | null): StudyProgress | null {
  return page ? { percent: null, label: "Kitap · son konum", value: `${page.currentPage}. sayfa`, detail: `Toplam ${page.totalPages} sayfa` } : null;
}

/** Missing rows never create an all-zero progress claim; duration must be known. */
export function verifiedVideoSummary(resourceId: string, payload: ResourceVideoLibraryResponse | null) {
  if (payload?.resource?.id !== resourceId || !Array.isArray(payload.playlists) || payload.playlists.some(p => !Array.isArray(p.videos))) return null;
  const videos = payload.playlists.flatMap(p => p.videos);
  if (!videos.length || new Set(videos.map(v => v.id)).size !== videos.length || !videos.some(v => v.progress != null)) return null;
  for (const video of videos) {
    const p = video.progress;
    if (!video.id || !Number.isInteger(video.durationSeconds) || video.durationSeconds <= 0 ||
      (p && (p.youtubePlaylistVideoId !== video.id || p.durationSeconds !== video.durationSeconds ||
        !nonnegative(p.watchedSeconds) || p.watchedSeconds > video.durationSeconds))) return null;
  }
  return summarizeResourceVideoProgress(payload.playlists);
}

export function videoProgressLabel(summary: ReturnType<typeof verifiedVideoSummary>): StudyProgress | null {
  return summary ? { percent: summary.progressPercent, label: "Video · kaynağa bağlı kayıtlar", value: studyPercentLabel(summary.progressPercent), detail: `${numberLabel.format(summary.watchedSeconds / 60)} / ${numberLabel.format(summary.totalDurationSeconds / 60)} dk izlendi` } : null;
}

function validDate(value: string | null | undefined): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

/** Presentation gate only: use the existing forecast, never generate a new date.
 * P48's fixed subject allocations are not the manual-week plan. Suppress its date
 * when capacity, material evidence, identity or fresh progress cannot be verified.
 */
export function resourceFinishEstimate(input: {
  task: RoadmapTask; roadmap: RoadmapResponse | null; manualPlan: boolean; today: string;
  page: ResourcePageProgress | null; video: ReturnType<typeof verifiedVideoSummary>;
}) {
  const { task, roadmap, manualPlan, today, page, video } = input;
  const id = taskMaterialResourceId(task);
  if (!id || !task.subject_id || manualPlan || !roadmap?.configured || !validDate(today)) return null;
  const subjects = roadmap.subjectForecasts ?? [];
  const matches = subjects.flatMap(subject => subject.resources.filter(r => r.resourceId === id).map(resource => ({ subject, resource })));
  if (matches.length !== 1) return null;
  const { subject, resource } = matches[0]!;
  const workload = roadmap.materialWorkloads?.[id];
  const capacity = roadmap.capacity?.effectiveWeeklyMinutes;
  const budget = roadmap.capacity?.planningBudgetMinutes;
  const allocation = subjects.reduce((sum, s) => sum + s.weeklyMinutes, 0);
  if (subject.subjectId !== task.subject_id || !nonnegative(subject.weeklyMinutes) || subject.weeklyMinutes <= 0 ||
    subjects.some(s => !nonnegative(s.weeklyMinutes)) || !capacity || !nonnegative(capacity) || allocation > capacity ||
    (budget != null && (!nonnegative(budget) || allocation > budget)) ||
    !workload || !nonnegative(workload.totalRemainingMinutes) || workload.totalRemainingMinutes <= 0 ||
    (!workload.page && !workload.video) || resource.completed ||
    !validDate(resource.forecastFinishDate) || resource.forecastFinishDate < today) return null;
  // Page workload currently uses current_page as if all earlier pages were covered.
  // This read contract cannot prove that; do not turn a position into a finish date.
  if (workload.page || page) return null;
  if (workload.video && (!video || workload.video.watchedSeconds !== video.watchedSeconds || workload.video.durationSeconds !== video.totalDurationSeconds)) return null;
  return { date: resource.forecastFinishDate, weeklyMinutes: subject.weeklyMinutes };
}

export const studyPercentLabel = (percent: number) => `%${numberLabel.format(percent)}`;
