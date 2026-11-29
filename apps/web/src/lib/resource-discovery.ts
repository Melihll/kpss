import type { SubjectForecast } from "./roadmap";

export const DISPLAYABLE_RESOURCE_TYPES = [
  "question_bank",
  "video_course",
  "book",
  "notes",
  "mock_book",
  "other",
] as const;

export interface DiscoveredResource {
  resourceId: string;
  subjectId: string;
  subjectName?: string;
  resourceName: string;
  publisher: string | null;
  resourceType: string;
  status: string;
}

const displayableTypes = new Set<string>(DISPLAYABLE_RESOURCE_TYPES);

export function mergeDiscoveredResources(
  subjectForecasts: readonly SubjectForecast[],
  discoveredResources: readonly DiscoveredResource[],
): SubjectForecast[] {
  const activeResources = discoveredResources.filter((resource) =>
    resource.status === "active" && displayableTypes.has(resource.resourceType)
  );

  const subjects = new Map(subjectForecasts.map(subject => [subject.subjectId, subject]));
  for (const resource of activeResources) {
    if (!subjects.has(resource.subjectId) && resource.subjectName) {
      subjects.set(resource.subjectId, {
        subjectId: resource.subjectId, subjectName: resource.subjectName, weeklyMinutes: 0,
        totalPlannedMinutes: 0, totalActualMinutes: 0, newSourceDate: null, resources: [],
      });
    }
  }
  return [...subjects.values()].map((subject) => {
    const byId = new Map(activeResources.filter(resource => resource.subjectId === subject.subjectId).map(resource => [resource.resourceId, resource]));
    if (!byId.size) return subject;
    const resources = subject.resources.map(item => {
      const current = byId.get(item.resourceId);
      byId.delete(item.resourceId);
      return current ? { ...item, resourceName: current.resourceName, publisher: current.publisher } : item;
    });
    const additions = [...byId.values()]
      .map((resource) => ({
        resourceId: resource.resourceId,
        resourceName: resource.resourceName,
        plannedMinutes: 0,
        actualMinutes: 0,
        progressPercent: 0,
        remainingMinutes: 0,
        forecastStartDate: null,
        forecastFinishDate: null,
        completed: false,
        publisher: resource.publisher,
        resourceType: resource.resourceType,
      }));

    return { ...subject, resources: [...resources, ...additions] };
  });
}
