import type { InitialReadiness, InitialResource } from "../lib/initial-manual-plan";
import { MANUAL_WEEK_PLAN_VERSION, type ManualWeekTopic } from "../lib/manual-week-plan";
import { addDays, taskName } from "../lib/roadmap";
import { canQuickEditWeekTask } from "../lib/week-interactions";
import type { WeekTask, WeeklyStudyView } from "../lib/weekly-study-view";

export type PlanCatalog = { subjects: Array<{ id: string; name: string }>; topics: ManualWeekTopic[]; resources: InitialResource[] };

export function planCatalog(data: InitialReadiness & { topics?: ManualWeekTopic[] }, profileId: string, weekStart: string): PlanCatalog {
  if (data.contractVersion !== MANUAL_WEEK_PLAN_VERSION || data.capabilityVersion !== 1 || data.profileId !== profileId || data.weekStartDate !== weekStart || !Array.isArray(data.topics)) {
    throw new Error("PLAN_CATALOG_MISMATCH");
  }
  const subjects = new Map(data.resources.map(resource => [resource.subjectId, resource.subjectName]));
  for (const subject of data.subjectsWithoutSources) subjects.set(subject.subjectId, subject.name);
  return {
    resources: data.resources,
    subjects: [...subjects].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "tr")),
    topics: data.topics.filter(topic => subjects.has(topic.subjectId) && ["topic", "subtopic"].includes(topic.nodeType)),
  };
}

export interface DraftStudy {
  id: string;
  date: string;
  subjectId: string;
  topicId: string;
  subjectName: string;
  topicName: string;
  minutes: number;
  resourceId?: string;
  workMode?: string;
  locked: boolean;
  counts: boolean;
}

export function canOpenWeekEditor(view: WeeklyStudyView) {
  return [view.currentWeek, view.nextWeek].includes(view.weekStart) && view.days.length === 7
    && view.days.every((day, index) => day.date === addDays(view.weekStart, index));
}

function canEditStudy(task: WeekTask, date: string, view: WeeklyStudyView) {
  if (date < view.today || task.progressMissing || !["planned", "ready", "rescheduled", "pending"].includes(task.status)
    || task.task_progress?.some(progress => progress.actual_study_minutes > 0 || progress.completed_minutes > 0)) return false;
  if (!task.protected) return true;
  return !view.materialDetailsUnavailable && !task.canonical_workload_identity && !task.canonical_boundary && !task.carried_from_task_id && !task.resource_section_id
    && (!task.material_scope || task.material_scope.kind === "resource") && canQuickEditWeekTask(task, view.today);
}

export function makeWeekDraft(view: WeeklyStudyView): DraftStudy[] {
  return view.days.flatMap(day => day.tasks.map(task => ({
    id: task.id,
    date: day.date,
    subjectId: task.subject_id ?? "",
    topicId: task.curriculum_node_id ?? "",
    subjectName: task.subjects?.name ?? "Ders",
    topicName: taskName(task),
    minutes: task.estimated_minutes,
    locked: !canEditStudy(task, day.date, view),
    counts: task.status !== "cancelled",
  })));
}

export function totalPlanned(studies: DraftStudy[]) {
  return studies.reduce((total, study) => study.counts ? total + study.minutes : total, 0);
}

export function summarizeWeekDraft(studies: DraftStudy[]) {
  const subjects = new Map<string, { name: string; minutes: number }>();
  let count = 0;
  let minutes = 0;
  for (const study of studies) {
    if (!study.counts) continue;
    const key = study.subjectId || study.subjectName;
    const subject = subjects.get(key) ?? { name: study.subjectName, minutes: 0 };
    subject.minutes += study.minutes;
    subjects.set(key, subject);
    count++;
    minutes += study.minutes;
  }
  const bySubject = [...subjects].map(([id, subject]) => ({ id, ...subject }))
    .sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name, "tr"));
  return { count, minutes, bySubject };
}

export function removeDraftStudy(studies: DraftStudy[], id: string) {
  if (!studies.some(study => study.id === id && !study.locked)) return studies;
  return studies.filter(study => study.id !== id);
}

export function draftMinutes(value: string) {
  const minutes = Number(value);
  return Number.isInteger(minutes) && minutes >= 1 && minutes <= 480 ? minutes : null;
}

export function moveDraftStudy(studies: DraftStudy[], id: string, date: string, allowedDates: string[]) {
  const study = studies.find(item => item.id === id);
  if (!study || study.locked || !allowedDates.includes(date) || study.date === date) return studies;
  return [...studies.filter(item => item.id !== id), { ...study, date }];
}
