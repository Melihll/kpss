import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VERSION = "manual-week-plan-v1";
const statuses: Record<string, number> = {
  UNAUTHORIZED: 401, EXAM_PROFILE_NOT_FOUND: 404, MANUAL_WEEK_PLAN_UNAVAILABLE: 503,
  INVALID_MANUAL_WEEK_PLAN_PAYLOAD: 422, INVALID_WEEK_START: 422,
  PLAN_ALREADY_EXISTS: 409, PROTECTED_COMMITMENT_EXISTS: 409, WEEK_PLAN_STALE: 409,
  REVIEW_PAYLOAD_MISMATCH: 409, IDEMPOTENCY_CONFLICT: 409, WEEK_PLAN_NOT_READY: 422,
  PLAN_CAPACITY_EXCEEDED: 422, INVALID_PLAN_CURRICULUM: 422, INVALID_PLAN_RESOURCE: 422,
};
const validWeek = (week: unknown): week is string => {
  if (typeof week !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(week)) return false;
  const date = new Date(`${week}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === week && date.getUTCDay() === 1;
};

// JWT has already been verified. Each RPC independently binds the owned profile and auth.uid().
export async function manualWeekPlanRoute(request: Request, route: string, client: SupabaseClient, json: (body: unknown, status?: number) => Response): Promise<Response | null> {
  if (!["/week-plan/readiness", "/week-plan/preview", "/week-plan/create", "/week-plan/operation"].includes(route)) return null;
  const reading = route.endsWith("/readiness") || route.endsWith("/operation");
  if (request.method !== (reading ? "GET" : "POST")) return json({ error: { code: "METHOD_NOT_ALLOWED" } }, 405);
  try {
    const params = new URL(request.url).searchParams;
    const body = reading ? null : await request.json();
    if (!reading && (!body || typeof body !== "object" || Array.isArray(body))) throw Error("INVALID_MANUAL_WEEK_PLAN_PAYLOAD");
    const profileId = body?.profileId ?? params.get("profileId");
    if (typeof profileId !== "string" || !UUID.test(profileId)) throw Error("INVALID_MANUAL_WEEK_PLAN_PAYLOAD");
    let result;
    if (route.endsWith("/operation")) {
      const operationId = params.get("operationId");
      if ([...params.keys()].some(k => !["profileId", "operationId"].includes(k)) || !operationId || !UUID.test(operationId)) throw Error("INVALID_MANUAL_WEEK_PLAN_PAYLOAD");
      result = await client.rpc("manual_week_plan_operation", { p_exam_profile_id: profileId, p_operation_id: operationId });
    } else {
      const week = body?.weekStartDate ?? params.get("weekStartDate");
      if (!validWeek(week)) throw Error("INVALID_MANUAL_WEEK_PLAN_PAYLOAD");
      if (reading) {
        if ([...params.keys()].some(k => !["profileId", "weekStartDate"].includes(k))) throw Error("INVALID_MANUAL_WEEK_PLAN_PAYLOAD");
        result = await client.rpc("manual_week_plan_readiness", { p_exam_profile_id: profileId, p_week_start: week });
      } else if (route.endsWith("/preview")) {
        if (Object.keys(body).some(k => !["profileId", "weekStartDate", "blocks"].includes(k))) throw Error("INVALID_MANUAL_WEEK_PLAN_PAYLOAD");
        result = await client.rpc("preview_manual_week_plan", { p_exam_profile_id: profileId, p_week_start: week, p_blocks: body.blocks });
      } else result = await client.rpc("create_manual_week_plan", { p_payload: body });
    }
    if (result.error) {
      if (["PGRST202", "42883", "42P01"].includes(result.error.code)) throw Error("MANUAL_WEEK_PLAN_UNAVAILABLE");
      if (["22P02", "22007", "22008"].includes(result.error.code)) throw Error("INVALID_MANUAL_WEEK_PLAN_PAYLOAD");
      throw result.error;
    }
    if (result.data?.contractVersion !== VERSION || (!route.endsWith("/operation") && result.data.profileId !== profileId)) throw Error("MANUAL_WEEK_PLAN_UNAVAILABLE");
    return json(result.data, route.endsWith("/create") ? 201 : 200);
  } catch (error) {
    const message = error instanceof Error ? error.message : String((error as { message?: unknown })?.message ?? "");
    const code = Object.keys(statuses).find(k => message.includes(k)) ?? "MANUAL_WEEK_PLAN_FAILED";
    return json({ error: { code, message: code } }, statuses[code] ?? 500);
  }
}
