// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { WeeklyStudyView } from "../lib/weekly-study-view";
import { WeeklyPlanEditor } from "./WeeklyPlanEditor";

const api = vi.hoisted(() => vi.fn());
vi.mock("../auth/AuthContext", () => ({ useAuth: () => ({ user: { id: "owner" } }) }));
vi.mock("../lib/app-api", () => ({ callAppApi: api, AppApiError: class extends Error {} }));

const weekStart = "2026-11-30";
const days = [weekStart, ...Array.from({ length: 6 }, (_, day) => `2026-12-0${day + 1}`)];
const readiness = {
  contractVersion: "manual-week-plan-v1", capabilityVersion: 1, profileId: "profile", weekStartDate: weekStart,
  nextWeek: weekStart, ready: true, reasons: [], weeklyBudgetMinutes: 420,
  days: Object.fromEntries(days.map(date => [date, 60])),
  resources: [{ id: "source", subjectId: "law", subjectName: "Hukuk", name: "Anayasa kitabı", workModes: ["book"] }],
  topics: [], subjectsWithoutSources: [],
};
const base = { profileId: "profile", weekStart, weekEnd: days[6], today: "2026-11-29",
  days: days.map(date => ({ date, tasks: [] })), revision: "initial" } as unknown as WeeklyStudyView;
const onCreated = vi.fn();
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  api.mockReset();
  onCreated.mockReset();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

const button = (label: string) => [...container.querySelectorAll("button")].find(item => item.textContent?.trim() === label)!;
const click = async (label: string) => act(async () => button(label).click());

async function mount() {
  await act(async () => root.render(createElement(WeeklyPlanEditor, {
    base, ownerId: "owner", initialDate: weekStart, liveView: base, creating: true, onCreated,
    onPreviewSave: vi.fn(), onClose: vi.fn(), renderDaySelector: () => null,
  })));
}

it("adds a lesson through the seven-day board and saves the reviewed plan only once", async () => {
  api.mockImplementation((path, { body }) => {
    if (path.startsWith("/week-plan/readiness")) return Promise.resolve(readiness);
    if (path === "/week-plan/preview") return Promise.resolve({ ...readiness, valid: true, totalMinutes: 30,
      reviewedPayloadHash: "hash", configurationRevision: "rev", blocks: body.blocks });
    return Promise.resolve({ weeklyPlanId: "new-plan", taskIds: ["task"], profileId: body.profileId,
      weekStartDate: body.weekStartDate, operationId: body.operationId });
  });
  await mount();
  expect(container.querySelectorAll(".week-editor-day")).toHaveLength(7);
  await act(async () => container.querySelector<HTMLButtonElement>(".week-editor-add")!.click());
  await click("Dersi Ekle");
  expect(container.querySelector(".week-editor-card")?.textContent).toContain("Anayasa kitabı");
  expect(api.mock.calls.map(([path]) => path)).not.toContain("/week-plan/create");
  await click("Planı İncele");
  expect(api).toHaveBeenCalledWith("/week-plan/preview", expect.objectContaining({ expectedUserId: "owner",
    body: { profileId: "profile", weekStartDate: weekStart, blocks: [{ plannedDate: weekStart, subjectId: "law",
      resourceId: "source", workMode: "book", estimatedMinutes: 30, topicId: null, detail: "" }] } }));
  expect(api.mock.calls.map(([path]) => path)).not.toContain("/week-plan/create");
  await act(async () => { const save = button("Haftayı Kaydet"); save.click(); save.click(); });
  expect(api.mock.calls.filter(([path]) => path === "/week-plan/create")).toHaveLength(1);
  expect(onCreated).toHaveBeenCalledOnce();
});

it("recovers a lost receipt with the original operation and avoids another write", async () => {
  let command: { operationId: string; profileId: string; weekStartDate: string };
  api.mockImplementation((path, { body }) => {
    if (path.startsWith("/week-plan/readiness")) return Promise.resolve(readiness);
    if (path === "/week-plan/preview") return Promise.resolve({ ...readiness, valid: true, totalMinutes: 30,
      reviewedPayloadHash: "hash", configurationRevision: "rev", blocks: body.blocks });
    if (path === "/week-plan/create") {
      command = body;
      return Promise.reject(new Error("Lost response"));
    }
    expect(path).toBe(`/week-plan/operation?profileId=profile&operationId=${command.operationId}`);
    return Promise.resolve({ outcome: "committed", result: {
      weeklyPlanId: "new-plan", taskIds: ["task"], profileId: command.profileId,
      weekStartDate: command.weekStartDate, operationId: command.operationId,
    } });
  });
  await mount();
  await act(async () => container.querySelector<HTMLButtonElement>(".week-editor-add")!.click());
  await click("Dersi Ekle");
  await click("Planı İncele");
  await click("Haftayı Kaydet");
  expect(onCreated).not.toHaveBeenCalled();
  expect(container.querySelector<HTMLButtonElement>(".week-editor-add")?.disabled).toBe(true);
  await click("Sonucu kontrol et");
  expect(api.mock.calls.filter(([path]) => path === "/week-plan/create")).toHaveLength(1);
  expect(onCreated).toHaveBeenCalledOnce();
});
