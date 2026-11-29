// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ProgressInsights } from "./ProgressInsights";
import { summarizeProgressSessions } from "../lib/progress-insights";

const result = vi.hoisted(() => vi.fn());
vi.mock("../auth/AuthContext", () => ({ useAuth: () => ({ user: { id: "test" } }) }));
vi.mock("../hooks/useProgressInsights", () => ({ useProgressInsights: result }));

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

async function mount() {
  await act(async () => root.render(createElement(MemoryRouter, null, createElement(ProgressInsights))));
}

it("updates the animated first-pass forecast when the topic pace changes", async () => {
  result.mockReturnValue({
    today: "2026-11-28", history: summarizeProgressSessions([], "2026-11-28"), examDate: "2027-01-30",
    projection: { completed: 12, inProgress: 3, remaining: 9, weeksRemaining: 10, projectedCompletionDate: "2027-02-06" },
  });
  await mount();
  expect(host.querySelector(".pi-forecast-output")?.textContent).toContain("sınav tarihini aşabilir");
  const faster = [...host.querySelectorAll<HTMLButtonElement>(".pi-forecast button")].find(button => button.textContent === "%25 daha hızlı")!;
  const priorTimeline = host.querySelector(".pi-timeline-track i");
  await act(async () => faster.click());
  expect(faster.getAttribute("aria-pressed")).toBe("true");
  expect(host.querySelector(".pi-forecast-output")?.textContent).toContain("23 Ocak 2027");
  expect(host.querySelector(".pi-forecast-output")?.textContent).toContain("sınava yetişebilir");
  expect(host.querySelector(".pi-timeline-track i")).not.toBe(priorTimeline);
});
