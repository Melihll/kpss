import type { ResourceProgressResponse } from "./resource-progress-ui";

export interface BookLocation { resourceId: string; page: number; total: number | null; ratio: number | null }

/** A saved coordinate in the authoritative resource response, never pages read.
 * The legacy percent/completed fields cannot establish completion and are unused.
 */
export function verifiedBookLocation(resourceId: string, payload: ResourceProgressResponse | null): BookLocation | null {
  const p = payload?.progress;
  if (payload?.resource?.id !== resourceId || payload.resource.resourceType !== "book" || !p || p.resourceId !== resourceId || !Number.isSafeInteger(p.currentPage) || p.currentPage < 0) return null;
  const validRange = Number.isSafeInteger(p.totalPages) && p.totalPages > 0 && p.currentPage <= p.totalPages;
  return { resourceId, page: p.currentPage, total: validRange ? p.totalPages : null, ratio: validRange ? p.currentPage / p.totalPages : null };
}
