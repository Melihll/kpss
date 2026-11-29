import { createClient } from "npm:@supabase/supabase-js@2";
import {
  buildDailyPlanSummary,
  generateWeeklyReport,
  localDayRange,
} from "../_shared/pilot.ts";
import { ensureP48WeekPlanForService } from "../_shared/p48-week.ts";
import { prepareDailyPlanNotification } from "../_shared/scheduler-plan.ts";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json" },
});

Deno.serve(async (request) => {
  if (request.method !== "POST") return json({ error: "METHOD_NOT_ALLOWED" }, 405);
  const expected = Deno.env.get("SCHEDULER_WORKER_SECRET");
  if (!expected || request.headers.get("X-Scheduler-Secret") !== expected) return json({ error: "FORBIDDEN" }, 403);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const body = await request.json().catch(() => ({}));
  const generated = await admin.rpc("generate_pilot_scheduled_actions", {
    p_reference: body.reference ?? new Date().toISOString(),
  });
  if (generated.error) throw generated.error;
  const claimed = await admin.rpc("claim_due_scheduled_actions", { p_limit: body.limit ?? 20, p_stale_seconds: 300 });
  if (claimed.error) throw claimed.error;
  const results: any[] = [];

  for (const action of claimed.data ?? []) {
    try {
      const profile = await admin.from("exam_profiles").select("*").eq("id", action.exam_profile_id)
        .eq("user_id", action.user_id).eq("status", "active").maybeSingle();
      if (profile.error) throw profile.error;
      if (!profile.data) throw new Error("NO_ACTIVE_EXAM_PROFILE");
      let result: Record<string, unknown> = { actionType: action.action_type };

      if (action.action_type === "daily_plan") {
        const prepared = await prepareDailyPlanNotification({
          ensurePlan: () => ensureP48WeekPlanForService(admin, action.user_id, profile.data, action.payload.localDate),
          buildSummary: () => buildDailyPlanSummary(admin, action.user_id, profile.data, action.payload.localDate),
        });
        result = { ...result, summary: prepared.summary, replan: prepared.replan };
      } else if (action.action_type === "data_gap_check") {
        const range = localDayRange(action.payload.gapDate);
        const sessions = await admin.from("study_sessions").select("id", { count: "exact", head: true })
          .eq("user_id", action.user_id).eq("exam_profile_id", action.exam_profile_id).eq("status", "completed")
          .gte("started_at", range.startUtc).lt("started_at", range.endUtc);
        if (sessions.error) throw sessions.error;
        if ((sessions.count ?? 0) > 0) result = { ...result, gap: false };
        else {
          const upserted = await admin.from("data_gap_events").upsert({
            user_id: action.user_id, exam_profile_id: action.exam_profile_id, gap_date: action.payload.gapDate,
            gap_type: "missing_study_confirmation",
          }, { onConflict: "user_id,gap_date,gap_type", ignoreDuplicates: true });
          if (upserted.error) throw upserted.error;
          const event = await admin.from("data_gap_events").select("*").eq("user_id", action.user_id)
            .eq("gap_date", action.payload.gapDate).eq("gap_type", "missing_study_confirmation").single();
          if (event.error) throw event.error;
          result = { ...result, gap: true, dataGapEventId: event.data.id };
        }
      } else if (action.action_type === "weekly_report") {
        const report = await generateWeeklyReport(admin, action.user_id, profile.data, action.payload.weekStartDate);
        result = { ...result, report };
      }

      const completed = await admin.rpc("complete_scheduled_action", { p_action_id: action.id, p_result: result });
      if (completed.error) throw completed.error;
      results.push({ id: action.id, status: "completed", ...result });
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : String(caught);
      const failed = await admin.rpc("fail_scheduled_action", { p_action_id: action.id, p_error: message });
      results.push({ id: action.id, status: "failed", error: failed.error?.message ?? message });
    }
  }

  return json({ ok: true, generated: generated.data, claimed: claimed.data?.length ?? 0, results });
});
