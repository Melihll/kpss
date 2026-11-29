import type { ResourceForecast, SubjectForecast } from "./roadmap";

export type MonthlyResource = ResourceForecast & { subjectName: string };

type TopicRecord = { id: string; subject_id: string; name: string };
type SubjectRecord = { name: string };
export interface MonthlyTask {
  planned_date: string | null;
  status: string;
  estimated_minutes: number;
  subject_id?: string | null;
  curriculum_node_id?: string | null;
  subjects?: SubjectRecord | SubjectRecord[] | null;
  curriculum_nodes?: TopicRecord | TopicRecord[] | null;
}

function single<T>(relation: T | T[] | null | undefined) {
  return Array.isArray(relation) ? relation.length === 1 ? relation[0] : undefined : relation ?? undefined;
}

function inMonth(date: string | null | undefined, month: string) {
  return date?.slice(0, 7) === month;
}

export function monthPlan(month: string, tasks: MonthlyTask[], subjects: SubjectForecast[]) {
  const scheduled = tasks.filter(task => inMonth(task.planned_date, month) && !["cancelled", "missed"].includes(task.status));
  const monthEnd = `${month}-31`;
  const resources: MonthlyResource[] = subjects.flatMap(subject => subject.resources
    .filter(resource => !resource.completed && resource.forecastStartDate && resource.forecastStartDate <= monthEnd &&
      (resource.forecastFinishDate ? resource.forecastFinishDate >= `${month}-01` : inMonth(resource.forecastStartDate, month)))
    .map(resource => ({ ...resource, subjectName: subject.subjectName })));
  const sortByFinish = (a: MonthlyResource, b: MonthlyResource) =>
    (a.forecastFinishDate ?? "9999-12-31").localeCompare(b.forecastFinishDate ?? "9999-12-31") || a.resourceName.localeCompare(b.resourceName, "tr");
  resources.sort(sortByFinish);
  const due = resources.filter(resource => inMonth(resource.forecastFinishDate, month));
  const scheduledMinutes = scheduled.reduce((total, task) => total + (Number.isFinite(task.estimated_minutes) && task.estimated_minutes > 0 ? task.estimated_minutes : 0), 0);
  const topics = new Map<string, { title: string; subject: string; date: string; openTasks: number }>();
  let unmatched = 0;
  for (const task of scheduled) {
    if (!task.curriculum_node_id) continue;
    const topic = single(task.curriculum_nodes);
    if (!task.planned_date || !task.subject_id || topic?.id !== task.curriculum_node_id || topic.subject_id !== task.subject_id || !topic.name.trim()) {
      unmatched++;
      continue;
    }
    const previous = topics.get(topic.id);
    topics.set(topic.id, {
      title: topic.name.trim(), subject: single(task.subjects)?.name ?? "Ders",
      date: previous && previous.date > task.planned_date ? previous.date : task.planned_date,
      openTasks: (previous?.openTasks ?? 0) + Number(task.status !== "completed"),
    });
  }
  const datedTopics = [...topics].sort(([, a], [, b]) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title, "tr"));
  return { scheduled, scheduledMinutes, resources, due, datedTopics, unmatched };
}
