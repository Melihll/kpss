import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function sessionIntegrityRoute(request: Request, route: string, client: SupabaseClient, json: (body: unknown, status?: number) => Response): Promise<Response | null> {
  const match = route.match(/^\/study-sessions\/([0-9a-f-]+)\/(finish-review|finish-confirm)$/);
  const retro = route === "/study-sessions/retroactive-confirm";
  if (!match && !retro) return null;
  if (match && !UUID.test(match[1]!)) return json({ error: { code: "SESSION_NOT_FOUND" } }, 404);
  if ((retro || match?.[2] === "finish-confirm") ? request.method !== "POST" : !["GET", "POST"].includes(request.method)) return json({ error: { code: "METHOD_NOT_ALLOWED" } }, 405);
  let result;
  let payload;
  if (retro || match?.[2] === "finish-confirm") {
    try { payload = await request.json(); }
    catch { return json({ error: { code: "INVALID_DURATION_CONFIRMATION" } }, 422); }
  }
  if (retro) result = await client.rpc("record_confirmed_retroactive_session", { p_payload: payload });
  else if (match![2] === "finish-confirm") result = await client.rpc("confirm_study_session_finish", { p_session_id: match![1], p_payload: payload });
  else result = await client.rpc(request.method === "GET" ? "preview_study_session_finish" : "prepare_study_session_finish", { p_session_id: match![1] });
  if (result.error) throw result.error;
  return json({ ...result.data, planMutationApplied: false, replanPreview: null }, retro ? 201 : 200);
}
