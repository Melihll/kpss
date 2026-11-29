import { callAppApi } from "./app-api";
import { supabase } from "./supabase";
import { InspectionIdentityError, type InspectionScope } from "./resource-inspection";

// Existing authenticated SELECT contracts only. No writer/player/catalog sync.
export async function readInspectionScope(resourceId: string, userId: string): Promise<InspectionScope> {
  const session = await supabase.auth.getSession();
  if (session.error) throw session.error;
  if (session.data.session?.user.id !== userId) throw new InspectionIdentityError("Session changed");
  const profile = await supabase.from("exam_profiles").select("id").eq("user_id", userId).eq("status", "active").maybeSingle();
  if (profile.error) throw profile.error;
  if (!profile.data?.id) throw new InspectionIdentityError("Active profile unavailable");
  const source = await supabase.from("resources").select("id,user_id,exam_profile_id").eq("id", resourceId).eq("user_id", userId).eq("exam_profile_id", profile.data.id).maybeSingle();
  if (source.error) throw source.error;
  if (source.data?.id !== resourceId || source.data.user_id !== userId || source.data.exam_profile_id !== profile.data.id) throw new InspectionIdentityError("Resource ownership mismatch");
  const after = await supabase.auth.getSession();
  if (after.error) throw after.error;
  if (after.data.session?.user.id !== userId) throw new InspectionIdentityError("Session changed");
  return { userId, profileId: profile.data.id, resourceId };
}
export function readInspectionGroup(resourceId: string, group: "progress" | "youtube-videos", userId: string) {
  return callAppApi<unknown>(`/resources/${encodeURIComponent(resourceId)}/${group}`, { method: "GET", expectedUserId: userId });
}
