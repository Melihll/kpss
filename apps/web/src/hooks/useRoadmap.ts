import { useCallback } from "react";
import { callAppApi } from "../lib/app-api";
import type { RoadmapResponse } from "../lib/roadmap";
import { useProductRead, useProductReadScope } from "./useProductReads";

// All three route consumers reuse the same GET within the active profile.
export function useRoadmap(options: { enabled?: boolean } = {}) {
  const userId = useProductReadScope()?.userId;
  const load = useCallback(() => userId
    ? callAppApi<RoadmapResponse>("/p48/roadmap", { expectedUserId: userId })
    : callAppApi<RoadmapResponse>("/p48/roadmap"), [userId]);
  return useProductRead("roadmap", load, options.enabled !== false);
}
