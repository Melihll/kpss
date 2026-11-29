import { afterEach, describe, expect, it, vi } from "vitest";
const auth = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("./supabase", () => ({ supabase: { auth } }));
import { callAppApi } from "./app-api";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetAllMocks(); });
describe("delayed progress request authority", () => {
  it.each(["/youtube-videos/catalog/progress", "/resources/book/progress"])("does not send a queued checkpoint under a different authenticated user: %s", async (path) => {
    auth.getSession.mockResolvedValue({ data: { session: { user: { id: "new-owner" }, access_token: "local-test-token" } }, error: null });
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    await expect(callAppApi(path, { method: "PUT", expectedUserId: "original-owner", body: {} })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each(["original-owner", undefined])("keeps matching and existing callers compatible: %s", async (expectedUserId) => {
    auth.getSession.mockResolvedValue({ data: { session: { user: { id: "original-owner" }, access_token: "local-test-token" } }, error: null });
    vi.stubEnv("VITE_SUPABASE_URL", "http://127.0.0.1:54321");
    const fetch = vi.fn(async () => ({ ok: true, json: async () => ({ saved: true }) }));
    vi.stubGlobal("fetch", fetch);
    expect(await callAppApi("/youtube-videos/catalog/progress", { method: "PUT", expectedUserId, body: {} })).toEqual({ saved: true });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe("regional read routing", () => {
  function mockSession() {
    auth.getSession.mockResolvedValue({ data: { session: { user: { id: "owner" }, access_token: "local-test-token" } }, error: null });
    vi.stubEnv("VITE_SUPABASE_URL", "https://test.supabase.co");
    vi.stubEnv("VITE_KPSS_APP_API_REGION", "ap-south-1");
  }
  it("retries an unavailable regional gateway only for an allowed GET", async () => {
    mockSession();
    const fetch = vi.fn().mockResolvedValueOnce({ status: 503 }).mockResolvedValueOnce({ ok: true, json: async () => ({ configured: true }) });
    vi.stubGlobal("fetch", fetch);
    await expect(callAppApi("/p48/roadmap")).resolves.toEqual({ configured: true });
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      "https://test.supabase.co/functions/v1/app-api/p48/roadmap?forceFunctionRegion=ap-south-1",
      "https://test.supabase.co/functions/v1/app-api/p48/roadmap",
    ]);
  });
  it("preserves strict week queries and never repeats a write", async () => {
    mockSession();
    const fetch = vi.fn().mockResolvedValue({ status: 503, ok: false, json: async () => ({}) });
    vi.stubGlobal("fetch", fetch);
    await expect(callAppApi("/week/view?profileId=profile")).rejects.toMatchObject({ code: "API_ERROR" });
    await expect(callAppApi("/study-sessions/start", { method: "POST", body: {} })).rejects.toMatchObject({ code: "API_ERROR" });
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      "https://test.supabase.co/functions/v1/app-api/week/view?profileId=profile",
      "https://test.supabase.co/functions/v1/app-api/study-sessions/start",
    ]);
  });
});
