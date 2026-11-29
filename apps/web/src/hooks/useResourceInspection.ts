import { useEffect, useRef, useState } from "react";
import { inspectCatalogResponse, inspectPageResponse, InspectionIdentityError, sameInspectionScope, type InspectionScope, type ReadState } from "../lib/resource-inspection";
import { readInspectionGroup, readInspectionScope } from "../lib/resource-inspection-api";
import type { ResourcePageProgress } from "../lib/resource-progress-ui";
import type { ResourceVideoLibraryResponse } from "../components/VideoPlayerDrawer";

type State = { key: string; page: ReadState<ResourcePageProgress | null>; catalog: ReadState<ResourceVideoLibraryResponse> };
const pending = { status: "loading" } as const;
export function useResourceInspection(resourceId: string | null, userId: string | null) {
  const key = JSON.stringify([userId, resourceId]);
  const generation = useRef(0);
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<State>({ key: "", page: pending, catalog: pending });
  useEffect(() => {
    const current = ++generation.current;
    let alive = true;
    let authority: InspectionScope | null = null;
    const active = () => alive && generation.current === current;
    setState({ key, page: pending, catalog: pending });
    if (!resourceId || !userId) return () => { alive = false; generation.current++; };
    const invalidate = (error: unknown) => {
      if (!active()) return;
      generation.current++;
      const status = error instanceof InspectionIdentityError ? "identity-mismatch" : "error";
      setState({ key, page: { status }, catalog: { status } });
    };
    const verify = async () => {
      const next = await readInspectionScope(resourceId, userId);
      if (authority && !sameInspectionScope(authority, next)) throw new InspectionIdentityError("Active profile changed");
      return next;
    };
    async function load<T>(group: "progress" | "youtube-videos", decode: (payload: unknown) => T, publish: (result: ReadState<T>) => void) {
      let result: ReadState<T>;
      try {
        const payload = await readInspectionGroup(resourceId!, group, userId!);
        result = { status: "ready", data: decode(payload) };
      } catch (error) {
        result = { status: error instanceof InspectionIdentityError ? "identity-mismatch" : "error" };
      }
      if (!active()) return;
      try { await verify(); } catch (error) { invalidate(error); return; }
      if (active()) publish(result);
    }
    void verify().then(scope => {
      if (!active()) return;
      authority = scope;
      void load("progress", payload => inspectPageResponse(payload, resourceId), page => setState(old => ({ ...old, page })));
      void load("youtube-videos", payload => inspectCatalogResponse(payload, resourceId), catalog => setState(old => ({ ...old, catalog })));
    }).catch(invalidate);
    // Revalidate on return and after existing profile/execution notifications.
    const recheck = () => { if (authority && active()) void verify().catch(invalidate); };
    const visibility = () => { if (document.visibilityState === "visible") recheck(); };
    window.addEventListener("focus", recheck);
    window.addEventListener("kpss:profile-changed", recheck);
    window.addEventListener("kpss:execution-changed", recheck);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      alive = false; generation.current++;
      window.removeEventListener("focus", recheck);
      window.removeEventListener("kpss:profile-changed", recheck);
      window.removeEventListener("kpss:execution-changed", recheck);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [key, resourceId, userId, revision]);
  // The render itself masks stale authority, before effect cleanup runs.
  return { page: state.key === key && userId && resourceId ? state.page : pending, catalog: state.key === key && userId && resourceId ? state.catalog : pending, retry: () => setRevision(value => value + 1) };
}
