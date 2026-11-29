import { useCallback } from "react";
import type { MonthlyTask } from "../lib/roadmap-month-plan";
import { supabase } from "../lib/supabase";
import { useProductRead, useProductReadScope, type ProductScope } from "./useProductReads";

export async function readRoadmapMonth({ userId, profileId }: ProductScope, month: string): Promise<MonthlyTask[]> {
  const nextMonth = new Date(`${month}-01T12:00:00Z`);
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
  const { data, count, error } = await supabase.from("tasks")
    .select("planned_date,status,estimated_minutes,subject_id,curriculum_node_id,subjects(name),curriculum_nodes!tasks_curriculum_subject_fk(id,subject_id,name)", { count: "exact" })
    .eq("user_id", userId).eq("exam_profile_id", profileId)
    .gte("planned_date", `${month}-01`).lt("planned_date", nextMonth.toISOString().slice(0, 10))
    .not("status", "in", "(cancelled,missed)").order("planned_date");
  if (error || !data || count !== data.length) throw new Error("ROADMAP_MONTH_TASKS_UNAVAILABLE");
  return data;
}

export function useRoadmapMonthTasks(month: string, expectedProfileId?: string) {
  const scope = useProductReadScope();
  const compatible = Boolean(scope && (!expectedProfileId || expectedProfileId === scope.profileId));
  const read = useCallback(() => readRoadmapMonth(scope!, month), [scope, month]);
  const result = useProductRead(`roadmap-month:${month}`, read, compatible);
  if (!compatible || result.error) return { status: "error" } as const;
  return result.data ? { status: "ready", tasks: result.data } as const : { status: "loading" } as const;
}
