// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { istanbulCalendarDay } from "../lib/exam-countdown";
import { createWeeklyStudyStore, useWeeklyStudyView, WeeklyStudyScope } from "./useWeeklyStudyView";

const api = vi.hoisted(() => vi.fn());
vi.mock("../lib/app-api", () => ({
  callAppApi: api,
  AppApiError: class extends Error { constructor(readonly code: string, message: string) { super(message); } },
}));
const week = "2026-11-23";
const data = (profileId = "profile") => ({ contractVersion: "weekly-study-view-v1", weekStart: week, currentWeek: week, today: istanbulCalendarDay(), profileId });

it("shares one network read across three Today consumers and reuses it on the Haftam route", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  api.mockReset();
  api.mockResolvedValue(data());
  const store = createWeeklyStudyStore("owner", "profile");
  const container = document.createElement("div");
  const root = createRoot(container);
  function TodayOrWeek() {
    const view = useWeeklyStudyView();
    return createElement("output", null, view.data?.weekStart ?? "loading");
  }
  const render = (names: string[]) => act(async () => root.render(createElement(WeeklyStudyScope.Provider, { value: store },
    names.map(key => createElement(TodayOrWeek, { key })))));
  try {
    await render(["streak", "chart", "breakdown"]);
    expect(container.textContent).toBe(week.repeat(3));
    expect(api).toHaveBeenCalledExactlyOnceWith("/week/view?profileId=profile", { method: "GET", expectedUserId: "owner" });
    await render(["haftam"]);
    expect(container.textContent).toBe(week);
    expect(api).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
});

it("does not republish a read that was pending before a study or plan change", async () => {
  api.mockReset();
  let settle!: (value: unknown) => void;
  api.mockImplementationOnce(() => new Promise(resolve => { settle = resolve; }));
  api.mockResolvedValueOnce({ ...data(), revision: "fresh" });
  const store = createWeeklyStudyStore("owner", "profile");
  const old = store.read("");
  store.invalidate();
  await store.read("");
  settle({ ...data(), revision: "old" });
  await old;
  expect(store.snapshot("").data?.revision).toBe("fresh");
});

it("rejects another profile and leaves the current week separate from selected weeks", async () => {
  api.mockReset();
  api.mockResolvedValueOnce(data());
  api.mockResolvedValueOnce({ ...data("foreign"), weekStart: "2026-11-30" });
  const store = createWeeklyStudyStore("owner", "profile");
  await store.read("");
  await store.read("2026-11-30");
  expect(store.snapshot("").data?.profileId).toBe("profile");
  expect(store.snapshot("2026-11-30")).toMatchObject({ data: null, error: "WEEK_VIEW_UNAVAILABLE" });
  expect(api).toHaveBeenLastCalledWith("/week/view?profileId=profile&weekStart=2026-11-30", { method: "GET", expectedUserId: "owner" });
  expect(createWeeklyStudyStore("another-owner", "other-profile").snapshot("").data).toBeNull();
});

it("keeps the confirmed weekly view visible during a background refresh", async () => {
  api.mockReset();
  api.mockResolvedValueOnce(data());
  let settle!: (value: unknown) => void;
  api.mockImplementationOnce(() => new Promise(resolve => { settle = resolve; }));
  const store = createWeeklyStudyStore("owner", "profile");
  await store.read("");
  const pending = store.read("", true);
  expect(store.snapshot("")).toMatchObject({ data: data(), loading: false });
  settle({ ...data(), revision: "new" });
  await pending;
  expect(store.snapshot("").data?.revision).toBe("new");
});
