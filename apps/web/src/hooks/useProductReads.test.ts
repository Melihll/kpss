import { expect, it, vi } from "vitest";
import { createProductReads } from "./useProductReads";

it("reuses a completed read and joins the same read from another route", async () => {
  const cache = createProductReads();
  const load = vi.fn(async () => ({ configured: true }));
  await Promise.all([cache.read("roadmap", load), cache.read("roadmap", load)]);
  await cache.read("roadmap", load);
  expect(load).toHaveBeenCalledTimes(1);
  expect(cache.snapshot("roadmap").data).toEqual({ configured: true });
  expect(createProductReads().snapshot("roadmap").data).toBeNull();
});

it("keeps a verified view during refresh, and drops a pre-mutation response when a new read starts", async () => {
  const cache = createProductReads();
  await cache.read("resource-page-marks", async () => ({ page: 35 }));
  let completeOld!: (data: { page: number }) => void;
  const old = cache.read("resource-page-marks", () => new Promise(resolve => { completeOld = resolve; }), true);
  await Promise.resolve();
  cache.invalidate(key => key === "resource-page-marks");
  expect(cache.snapshot("resource-page-marks").data).toEqual({ page: 35 });
  await cache.read("resource-page-marks", async () => ({ page: 12 }));
  completeOld({ page: 99 });
  await old;
  expect(cache.snapshot("resource-page-marks").data).toEqual({ page: 12 });
});
