import { expect, it } from "vitest";
import { monthPlan, type MonthlyTask } from "./roadmap-month-plan";
import type { ResourceForecast, SubjectForecast } from "./roadmap";

const month = "2026-12";
const topic = { id: "constitution", subject_id: "law", name: "Anayasa Hukuku" };
const task: MonthlyTask = { planned_date: "2026-12-03", status: "planned", estimated_minutes: 30,
  subject_id: "law", curriculum_node_id: "constitution", subjects: { name: "Hukuk" }, curriculum_nodes: topic };

it("uses only dated tasks in the selected month and one verified date per topic", () => {
  const model = monthPlan(month, [task,
    { ...task, planned_date: "2026-12-12", status: "completed", estimated_minutes: 45, curriculum_nodes: [topic] },
    { ...task, planned_date: "2026-12-24", status: "cancelled" },
    { ...task, planned_date: "2027-01-03" },
    { ...task, planned_date: "2026-12-21", curriculum_nodes: { ...topic, subject_id: "other" } },
  ], []);
  expect(model.scheduledMinutes).toBe(105);
  expect(model.datedTopics).toEqual([["constitution", { title: "Anayasa Hukuku", subject: "Hukuk", date: "2026-12-12", openTasks: 1 }]]);
  expect(model.unmatched).toBe(1);
});

it("separates due resources from later and unbounded estimates", () => {
  const resource: ResourceForecast = { resourceId: "due", resourceName: "Kaynak", plannedMinutes: 120, actualMinutes: 20,
    progressPercent: 17, remainingMinutes: 0, forecastStartDate: "2026-11-20", forecastFinishDate: "2026-12-12", completed: false };
  const subject: SubjectForecast = { subjectId: "law", subjectName: "Hukuk", weeklyMinutes: 300, totalPlannedMinutes: 600, totalActualMinutes: 20, newSourceDate: null, resources: [
    resource,
    { ...resource, resourceId: "next", forecastFinishDate: "2027-01-10" },
    { ...resource, resourceId: "unknown", forecastStartDate: "2026-12-24", forecastFinishDate: null },
    { ...resource, resourceId: "early-unknown", forecastFinishDate: null },
    { ...resource, resourceId: "completed", completed: true },
    { ...resource, resourceId: "old", forecastFinishDate: "2026-11-30" },
  ] };
  const model = monthPlan(month, [], [subject]);
  expect(model.resources.map(item => item.resourceId)).toEqual(["due", "next", "unknown"]);
  expect(model.due.map(item => item.resourceId)).toEqual(["due"]);
  expect(model.datedTopics).toEqual([]);
});
