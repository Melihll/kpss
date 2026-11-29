import { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import type { MonthlyTask } from "../lib/roadmap-month-plan";
import { supabase } from "../lib/supabase";

type Result = { status: "loading" } | { status: "error" } | { status: "ready"; tasks: MonthlyTask[] };

export function useRoadmapMonthTasks(month: string, expectedProfileId?: string) {
  const { user } = useAuth();
  const userId = user?.id;
  const key = `${userId ?? ""}|${expectedProfileId ?? ""}|${month}`;
  const [snapshot, setSnapshot] = useState<{ key: string; data: Result }>();

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    async function load() {
      const { data: profile, error: profileError } = await supabase.from("exam_profiles").select("id")
        .eq("user_id", userId!).eq("status", "active").maybeSingle();
      if (cancelled) return;
      if (profileError || !profile || (expectedProfileId && expectedProfileId !== profile.id)) throw new Error("ROADMAP_PROFILE_UNAVAILABLE");
      const nextMonth = new Date(`${month}-01T12:00:00Z`);
      nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
      const { data, count, error } = await supabase.from("tasks")
        .select("planned_date,status,estimated_minutes,subject_id,curriculum_node_id,subjects(name),curriculum_nodes!tasks_curriculum_subject_fk(id,subject_id,name)", { count: "exact" })
        .eq("user_id", userId!).eq("exam_profile_id", profile.id)
        .gte("planned_date", `${month}-01`).lt("planned_date", nextMonth.toISOString().slice(0, 10))
        .not("status", "in", "(cancelled,missed)").order("planned_date");
      if (cancelled) return;
      if (error || !data || count !== data.length) throw new Error("ROADMAP_MONTH_TASKS_UNAVAILABLE");
      setSnapshot({ key, data: { status: "ready", tasks: data } });
    }
    void load().catch(() => { if (!cancelled) setSnapshot({ key, data: { status: "error" } }); });
    return () => { cancelled = true; };
  }, [expectedProfileId, key, month, userId]);

  return snapshot?.key === key ? snapshot.data : { status: "loading" } as const;
}
