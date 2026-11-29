import { useCallback } from "react";
import { DISPLAYABLE_RESOURCE_TYPES, type DiscoveredResource } from "../lib/resource-discovery";
import { validateResourcePageForm, type ResourcePageProgress } from "../lib/resource-progress-ui";
import { supabase } from "../lib/supabase";
import { useProductRead, useProductReadScope, type ProductScope } from "./useProductReads";

interface ResourceRow {
  id: string; subject_id: string; name: string; publisher: string | null;
  resource_type: string; status: string; subjects: { name: string } | null;
}

export async function readResourceLibrary({ userId, profileId }: ProductScope): Promise<DiscoveredResource[]> {
  const { data, error } = await supabase.from("resources")
    .select("id,subject_id,name,publisher,resource_type,status,subjects(name)")
    .eq("user_id", userId).eq("exam_profile_id", profileId).eq("status", "active")
    .in("resource_type", [...DISPLAYABLE_RESOURCE_TYPES]).order("created_at");
  if (error) throw error;
  return ((data ?? []) as unknown as ResourceRow[]).map(resource => ({
    resourceId: resource.id, subjectId: resource.subject_id, subjectName: resource.subjects?.name,
    resourceName: resource.name, publisher: resource.publisher, resourceType: resource.resource_type, status: resource.status,
  }));
}

export function useResourceDiscovery() {
  const scope = useProductReadScope();
  const read = useCallback(() => scope ? readResourceLibrary(scope) : Promise.resolve([]), [scope]);
  const { data, ...status } = useProductRead("resource-library", read);
  return { ...status, resources: data ?? [], scope: data && scope ? { userId: scope.userId, profileId: scope.profileId } : null };
}

export function useResourcePageMarks() {
  const scope = useProductReadScope();
  const read = useCallback(async () => {
    if (!scope) return {};
    const { data, count, error } = await supabase.from("resource_progress")
      .select("resource_id,current_page,total_pages,created_at,updated_at", { count: "exact" })
      .eq("user_id", scope.userId).eq("exam_profile_id", scope.profileId);
    if (error || !data || count !== data.length) throw new Error("RESOURCE_PAGE_MARKS_UNAVAILABLE");
    const marks: Record<string, ResourcePageProgress> = {};
    for (const row of data) {
      if (validateResourcePageForm({ currentPage: row.current_page, totalPages: row.total_pages })) continue;
      marks[row.resource_id] = {
        resourceId: row.resource_id, currentPage: row.current_page, totalPages: row.total_pages,
        progressPercent: Math.round(row.current_page / row.total_pages * 100),
        completed: row.current_page === row.total_pages, createdAt: row.created_at, updatedAt: row.updated_at,
      };
    }
    return marks;
  }, [scope]);
  return useProductRead("resource-page-marks", read).data ?? {};
}
