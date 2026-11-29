// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ResourcesPage } from "./ResourcesPage";
const fixture = vi.hoisted(() => ({ call: vi.fn(), marks: vi.fn(), loading: false, resources: [] as unknown[], data: { currentWeek: { tasks: [] }, subjectForecasts: [{ subjectId: "math", subjectName: "Matematik", resources: [{ resourceId: "book", resourceName: "Unutulmuş süre örneği", resourceType: "book", actualMinutes: 1800, plannedMinutes: 30, progressPercent: 100, completed: true, forecastFinishDate: null }] }] } }));
vi.mock("../hooks/useRoadmap", () => ({ useRoadmap: () => ({ data: fixture.loading ? null : fixture.data, loading: fixture.loading, error: null, retry: vi.fn() }) }));
vi.mock("../hooks/useResourceDiscovery", () => ({ useResourceDiscovery: () => ({ resources: fixture.resources, loading: false, error: null, retry: vi.fn() }), useResourcePageMarks: fixture.marks }));
vi.mock("../lib/app-api", () => ({ callAppApi: fixture.call }));
vi.mock("../lib/supabase", () => ({ supabase: {} }));
vi.mock("../components/ResourceDetailDrawer", () => ({ ResourceDetailDrawer: () => null }));
vi.mock("../components/ResourceInspectionDrawer", () => ({ ResourceInspectionDrawer: () => null }));
vi.mock("../components/Icon", () => ({ Icon: () => null }));
let container: HTMLDivElement, root: Root;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true); vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  HTMLElement.prototype.scrollIntoView = vi.fn(); fixture.call.mockReset(); fixture.marks.mockReset().mockReturnValue({});
  fixture.loading = false; fixture.resources = [];
  container = document.createElement("div"); document.body.append(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); });
async function mount() { await act(async () => root.render(createElement(MemoryRouter, null, createElement(ResourcesPage)))); }
it("1800 timer minutes cannot become 100% material progress or completed book", async () => {
  await mount();
  const row = container.querySelector(".library-resource-row")!;
  expect(row.textContent).toContain("Materyal ilerlemesi için kaynağı aç");
  expect(row.textContent).not.toContain("%100"); expect(row.textContent).not.toContain("Tamamlandı");
  expect(fixture.call).not.toHaveBeenCalled();
});
it("explicit page position stays a coordinate despite an inflated time forecast", async () => {
  fixture.marks.mockReturnValue({ book: { resourceId: "book", currentPage: 10, totalPages: 200, progressPercent: 5, completed: false, createdAt: null, updatedAt: null } }); await mount();
  const row = container.querySelector(".library-resource-row")!;
  expect(row.textContent).toContain("10. sayfa"); expect(row.textContent).toContain("10 / 200 sayfa"); expect(row.textContent).not.toContain("Tamamlandı");
  expect(row.querySelector(".library-progress")?.getAttribute("aria-label")).toContain("Son kaydedilen konum");
  expect(row.textContent).not.toContain("%5");
});
it("the final saved page is not presented as completed learning or a forecast date", async () => {
  fixture.marks.mockReturnValue({ book: { resourceId: "book", currentPage: 200, totalPages: 200, progressPercent: 100, completed: true, createdAt: null, updatedAt: null } }); await mount();
  const row = container.querySelector(".library-resource-row")!;
  expect(row.textContent).toContain("Son sayfada");
  expect(row.textContent).toContain("Henüz hesaplanamıyor");
  expect(row.textContent).not.toContain("Tamamlandı");
  expect(row.textContent).not.toContain("%100");
});
it("does not put another resource's response into the list cache", async () => {
  fixture.marks.mockReturnValue({ foreign: { resourceId: "foreign", currentPage: 99, totalPages: 200, createdAt: null, updatedAt: null } }); await mount();
  expect(container.querySelector(".library-resource-row")?.textContent).not.toContain("99.");
  expect(container.querySelector(".library-progress")?.textContent).toContain("Materyal ilerlemesi için kaynağı aç");
});
it("shows the real source list while the optional roadmap request is still pending", async () => {
  fixture.loading = true;
  fixture.resources = [{ resourceId: "book", resourceName: "Doğrulanmış kitap", resourceType: "book", subjectId: "math", subjectName: "Matematik", status: "active" }];
  await mount();
  expect(container.querySelector(".library-resource-row")?.textContent).toContain("Doğrulanmış kitap");
  expect(container.querySelector(".resource-page-skeleton")).toBeNull();
});
