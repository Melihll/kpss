import { expect, it } from "vitest";
import type { InitialReadiness } from "../lib/initial-manual-plan";
import type { WeeklyStudyView } from "../lib/weekly-study-view";
import { canOpenWeekEditor, draftMinutes, makeWeekDraft, moveDraftStudy, planCatalog, removeDraftStudy, summarizeWeekDraft, totalPlanned } from "./weekly-plan-draft";

const week = "2026-11-23";
const today = "2026-11-27";
const tomorrow = "2026-11-28";
const task = { id: "active-plan-task", title: "Hukuk · Anayasa", subject_id: "law", curriculum_node_id: "constitution", subjects: { name: "Hukuk" }, status: "planned", estimated_minutes: 30 };

it("retains recorded and past tasks, while moving a planned task without changing its identity", () => {
  const view = { today, days: [
    { date: "2026-11-26", tasks: [{ ...task, id: "past" }] },
    { date: today, tasks: [task, { ...task, id: "complete", status: "completed" }, { ...task, id: "protected", protected: true }, { ...task, id: "missing", progressMissing: true }, { ...task, id: "worked", task_progress: [{ actual_study_minutes: 7, completed_minutes: 0 }] }] },
  ] } as unknown as WeeklyStudyView;
  const original = makeWeekDraft(view);
  for (const id of ["past", "complete", "protected", "missing", "worked"]) expect(moveDraftStudy(original, id, tomorrow, [today, tomorrow])).toBe(original);
  expect(moveDraftStudy(original, task.id, "2026-11-26", [today, tomorrow])).toBe(original);
  const moved = moveDraftStudy(original, task.id, tomorrow, [today, tomorrow]);
  expect(moved.at(-1)).toMatchObject({ id: task.id, date: tomorrow, subjectId: "law", topicId: "constitution", minutes: 30 });
  expect(original[1]?.date).toBe(today);
  expect(totalPlanned(moved)).toBe(totalPlanned(original));
});

it("requires the scoped catalog and lists active subjects both with and without sources", () => {
  const catalog = {
    contractVersion: "manual-week-plan-v1", capabilityVersion: 1, profileId: "profile", weekStartDate: week,
    resources: [{ subjectId: "law", subjectName: "Hukuk" }], subjectsWithoutSources: [{ subjectId: "math", name: "Matematik" }],
    topics: [{ id: "constitution", subjectId: "law", name: "Anayasa", nodeType: "topic" }, { id: "problems", subjectId: "math", name: "Problemler", nodeType: "topic" }, { id: "other", subjectId: "other", name: "Diğer", nodeType: "topic" }],
  } as InitialReadiness & { topics: ReturnType<typeof planCatalog>["topics"] };
  expect(() => planCatalog(catalog, "wrong-profile", week)).toThrow();
  expect(() => planCatalog(catalog, "profile", tomorrow)).toThrow();
  expect(planCatalog(catalog, "profile", week).topics.map(topic => topic.id)).toEqual(["constitution", "problems"]);
});

it("lets eligible manual commitments be edited in the draft but leaves evidence-bound work protected", () => {
  const manual = { ...task, planned_date: today, source_reason: "manual", protected: true };
  const view = { today, days: [{ date: today, tasks: [manual,
    { ...manual, id: "scope", material_scope: { kind: "page_range" } },
    { ...manual, id: "canonical", canonical_workload_identity: "identity" },
    { ...manual, id: "missed", status: "missed" },
    { ...manual, id: "cancelled", status: "cancelled" },
  ] }] } as unknown as WeeklyStudyView;
  const draft = makeWeekDraft(view);
  expect(draft.map(study => study.locked)).toEqual([false, true, true, true, true]);
  expect(totalPlanned(draft)).toBe(120);
  expect(makeWeekDraft({ ...view, materialDetailsUnavailable: true })[0]?.locked).toBe(true);
});

it("requires all seven ordered days and valid whole-minute input", () => {
  const view = { currentWeek: week, weekStart: week, days: [23, 24, 25, 26, 27, 28, 29].map(day => ({ date: `2026-11-${day}` })) } as WeeklyStudyView;
  expect(canOpenWeekEditor(view)).toBe(true);
  expect(canOpenWeekEditor({ ...view, days: view.days.slice(1) })).toBe(false);
  expect(canOpenWeekEditor({ ...view, currentWeek: tomorrow })).toBe(false);
  expect(["0", "12.5", "481", "", "45"].map(draftMinutes)).toEqual([null, null, null, null, 45]);
});

it("updates weekly and subject totals after a single removal and preserves recorded work", () => {
  const view = { today, days: [{ date: today, tasks: [task,
    { ...task, id: "recorded", status: "completed", estimated_minutes: 45 },
    { ...task, id: "math", subject_id: "math", subjects: { name: "Matematik" }, estimated_minutes: 60 },
    { ...task, id: "cancelled", status: "cancelled", estimated_minutes: 90 },
  ] }] } as unknown as WeeklyStudyView;
  const draft = makeWeekDraft(view);
  expect(summarizeWeekDraft(draft)).toEqual({ count: 3, minutes: 135, bySubject: [
    { id: "law", name: "Hukuk", minutes: 75 }, { id: "math", name: "Matematik", minutes: 60 },
  ] });
  expect(removeDraftStudy(draft, "recorded")).toBe(draft);
  const updated = removeDraftStudy(draft, task.id);
  expect(draft).toHaveLength(4);
  expect(summarizeWeekDraft(updated)).toEqual({ count: 2, minutes: 105, bySubject: [
    { id: "math", name: "Matematik", minutes: 60 }, { id: "law", name: "Hukuk", minutes: 45 },
  ] });
});
