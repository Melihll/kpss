import { callAppApi } from './app-api';
import type { ResourcePageProgress, ResourceProgressResponse } from './resource-progress-ui';
export class PageCheckpointError extends Error {}
type Position = { currentPage: number; totalPages: number };
type Read = ResourceProgressResponse & { writeContract?: unknown };
export interface PreparedPageCheckpoint { resourceId: string; context: null }
export interface PageCheckpointCommand { next: Position }
const samePosition = (a: Position | null, b: Position | null) => a === null || b === null ? a === b : a.currentPage === b.currentPage && a.totalPages === b.totalPages;
export async function preparePageCheckpoint(resourceId: string, shown: ResourcePageProgress | null, expectedUserId?: string): Promise<PreparedPageCheckpoint> {
  const result = await callAppApi<Read>(`/resources/${resourceId}/progress`, expectedUserId ? { expectedUserId } : undefined);
  if (result.resource?.id !== resourceId || !('progress' in result) || !samePosition(result.progress, shown)) throw new PageCheckpointError('Sayfa kaydı değişti. Ekranı yenileyip yeniden inceleyin.');
  if (result.writeContract) throw new PageCheckpointError('Sayfa kayıt sözleşmesi doğrulanamadı.');
  return { resourceId, context: null };
}
export function pageCheckpointCommand(_prepared: PreparedPageCheckpoint, _next: Position): PageCheckpointCommand | null { return null; }
export async function savePageCheckpoint(prepared: PreparedPageCheckpoint, next: Position, _command: PageCheckpointCommand | null, expectedUserId?: string): Promise<ResourcePageProgress> {
  const path = `/resources/${prepared.resourceId}/progress`;
  const result = await callAppApi<ResourceProgressResponse>(path, { method: 'PUT', body: next, ...(expectedUserId ? { expectedUserId } : {}) });
  if (!result.progress || result.progress.resourceId !== prepared.resourceId) throw new PageCheckpointError('Kaynak konumu doğrulanamadı.');
  return result.progress;
}
