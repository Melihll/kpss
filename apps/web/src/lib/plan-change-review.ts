export interface PlanReviewItem {
  id: string;
  date: string;
  subjectId: string;
  resourceId: string;
  workMode: string;
  detail: string;
  minutes: number;
}

export interface PlanChange {
  id: string;
  before?: PlanReviewItem;
  after?: PlanReviewItem;
  labels: string[];
}

/** Describes the current editor draft. It does not authorize or apply a plan. */
export function reviewPlanChanges(before: PlanReviewItem[], after: PlanReviewItem[]) {
  const originals = new Map(before.map(item => [item.id, item]));
  const candidates = new Map(after.map(item => [item.id, item]));
  const changes: PlanChange[] = [];
  const unchanged: PlanReviewItem[] = [];

  for (const item of after) {
    const original = originals.get(item.id);
    if (!original) {
      changes.push({ id: item.id, after: item, labels: ["Eklendi"] });
      continue;
    }
    const labels: string[] = [];
    if (original.date !== item.date) labels.push("Taşındı");
    if (original.minutes !== item.minutes) labels.push("Süre değişti");
    if (original.subjectId !== item.subjectId || original.resourceId !== item.resourceId
      || original.workMode !== item.workMode || original.detail.trim() !== item.detail.trim()) {
      labels.push("İçerik değişti");
    }
    if (labels.length) changes.push({ id: item.id, before: original, after: item, labels });
    else unchanged.push(item);
  }
  for (const item of before) {
    if (!candidates.has(item.id)) changes.push({ id: item.id, before: item, labels: ["Kaldırıldı"] });
  }
  return { changes, unchanged };
}
