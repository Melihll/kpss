import { AppApiError, callAppApi } from "./app-api";
import { DISPLAYABLE_RESOURCE_TYPES } from "./resource-discovery";
import { readInspectionScope } from "./resource-inspection-api";
import { supabase } from "./supabase";

export type ResourceManagementScope = { userId: string; profileId: string };
export type ResourceIdentity = { name: string; publisher: string | null };
type ResourceType = typeof DISPLAYABLE_RESOURCE_TYPES[number];

async function requireActiveProfile({ userId, profileId }: ResourceManagementScope) {
  const { data: session, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || session.session?.user.id !== userId) throw new Error("Oturum değişti. Sayfayı yenile.");
  const { data, error } = await supabase.from("exam_profiles").select("id")
    .eq("user_id", userId).eq("status", "active").maybeSingle();
  if (error) throw error;
  if (data?.id !== profileId) throw new Error("Aktif çalışma profili değişti. Sayfayı yenile.");
}

async function ownedResource(scope: ResourceManagementScope, resourceId: string) {
  const authority = await readInspectionScope(resourceId, scope.userId);
  if (authority.profileId !== scope.profileId) throw new Error("Aktif çalışma profili değişti. Sayfayı yenile.");
}

function identity(input: ResourceIdentity): ResourceIdentity {
  const name = input.name.trim();
  const publisher = input.publisher?.trim() || null;
  if (!name || name.length > 200 || (publisher?.length ?? 0) > 160) throw new Error("Kaynak adını ve yayıncıyı kontrol et.");
  return { name, publisher };
}

export async function readManagementSubjects(scope: ResourceManagementScope) {
  await requireActiveProfile(scope);
  const { data, error } = await supabase.from("user_subjects")
    .select("subject_id,subjects!inner(name)").eq("user_id", scope.userId)
    .eq("exam_profile_id", scope.profileId).eq("status", "active");
  if (error) throw error;
  return (data ?? []).flatMap(row => {
    const subject = Array.isArray(row.subjects) ? row.subjects[0] : row.subjects;
    return subject?.name ? [{ id: row.subject_id as string, name: subject.name }] : [];
  }).sort((a, b) => a.name.localeCompare(b.name, "tr"));
}

export async function createManagedResource(scope: ResourceManagementScope, input: ResourceIdentity & {
  subjectId: string; resourceType: ResourceType;
}) {
  const fields = identity(input);
  if (!DISPLAYABLE_RESOURCE_TYPES.includes(input.resourceType)) throw new Error("Kaynak türünü seç.");
  if (!(await readManagementSubjects(scope)).some(subject => subject.id === input.subjectId)) throw new Error("Aktif bir ders seç.");
  await requireActiveProfile(scope);
  const { data, error } = await supabase.from("resources").insert({
    user_id: scope.userId, exam_profile_id: scope.profileId, subject_id: input.subjectId,
    ...fields, resource_type: input.resourceType, resource_role: "reinforcement", difficulty: "unknown", status: "active",
  }).select("id").single();
  if (error) throw error;
  return data.id as string;
}

export async function editManagedResource(scope: ResourceManagementScope, resourceId: string, input: ResourceIdentity) {
  const fields = identity(input);
  await ownedResource(scope, resourceId);
  const { data, error } = await supabase.from("resources").update(fields)
    .eq("user_id", scope.userId).eq("exam_profile_id", scope.profileId).eq("id", resourceId)
    .select("name,publisher").single();
  if (error) throw error;
  return data as ResourceIdentity;
}

export function parseManagementPlaylist(value: string) {
  let url: URL;
  try { url = new URL(value.trim()); } catch { throw new Error("Geçerli bir YouTube playlist bağlantısı gir."); }
  const playlistId = url.searchParams.get("list");
  if (url.protocol !== "https:" || !["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"].includes(url.hostname)
    || url.username || url.password || url.port || url.searchParams.getAll("list").length !== 1
    || !playlistId || !/^[A-Za-z0-9_-]{4,128}$/.test(playlistId)) {
    throw new Error("Geçerli bir YouTube playlist bağlantısı gir.");
  }
  return { playlistId, sourceUrl: `https://www.youtube.com/playlist?list=${playlistId}` };
}

export async function readManagementPlaylistTopics(scope: ResourceManagementScope, resourceId: string) {
  await ownedResource(scope, resourceId);
  const { data: resource, error } = await supabase.from("resources").select("subject_id,status")
    .eq("id", resourceId).eq("user_id", scope.userId).eq("exam_profile_id", scope.profileId).single();
  if (error) throw error;
  if (resource.status !== "active") throw new Error("Bu kaynak aktif değil.");
  const [topics, links] = await Promise.all([
    supabase.from("curriculum_nodes").select("id,name").eq("subject_id", resource.subject_id)
      .eq("node_type", "topic").eq("is_active", true).order("sort_order"),
    supabase.from("topic_resource_links").select("curriculum_node_id,youtube_playlist_id")
      .eq("user_id", scope.userId).eq("exam_profile_id", scope.profileId).eq("resource_id", resourceId),
  ]);
  if (topics.error) throw topics.error;
  if (links.error) throw links.error;
  const byTopic = new Map((links.data ?? []).map(row => [row.curriculum_node_id, row]));
  return (topics.data ?? []).map((topic) => {
    const row = byTopic.get(topic.id);
    return { id: topic.id as string, name: topic.name as string, playlistId: (row?.youtube_playlist_id ?? null) as string | null, hasLink: Boolean(row) };
  });
}

export async function attachManagedPlaylist(scope: ResourceManagementScope, resourceId: string, topicId: string, url: string, expectedPlaylist: string | null = null) {
  const { playlistId, sourceUrl } = parseManagementPlaylist(url);
  const topic = (await readManagementPlaylistTopics(scope, resourceId)).find(item => item.id === topicId);
  if (!topic || topic.playlistId !== expectedPlaylist) throw new Error("Konu bağlantısı değişti. Formu yeniden açıp güncel bağlantıyı kontrol et.");
  await requireActiveProfile(scope);
  const owner = { user_id: scope.userId, exam_profile_id: scope.profileId };
  const catalog = supabase.from("youtube_playlists");
  const current = topic.playlistId && await catalog.select("id,youtube_playlist_id")
    .match(owner).eq("id", topic.playlistId).single();
  if (current) {
    if (current.error) throw current.error;
    if (current.data.youtube_playlist_id === playlistId) return topic.playlistId!;
    const { data: tasks, error } = await supabase.from("tasks").select("id")
      .match(owner)
      .or(`resource_id.eq.${resourceId},canonical_boundary->>resourceId.eq.${resourceId}`)
      .in("status", ["planned", "ready", "in_progress", "partially_completed", "rescheduled"]).limit(1);
    if (error) throw error;
    if (tasks?.length) throw new Error("Bu kaynağa bağlı açık görevler var. Playlisti değiştirmeden önce bu görevleri bitir veya yeni playlisti doğru derste ayrı bir kaynağa ekle.");
  }
  // Reuse a shared catalog within this profile without modifying it or any existing link.
  const { error: insertError } = await catalog.upsert({
    ...owner, youtube_playlist_id: playlistId, source_url: sourceUrl,
  }, { onConflict: "user_id,exam_profile_id,youtube_playlist_id", ignoreDuplicates: true });
  if (insertError) throw insertError;
  const { data: playlist, error } = await supabase.from("youtube_playlists").select("id")
    .eq("user_id", scope.userId).eq("exam_profile_id", scope.profileId).eq("youtube_playlist_id", playlistId).single();
  if (error) throw error;
  await ownedResource(scope, resourceId);
  const table = supabase.from("topic_resource_links");
  const base = table.update({ youtube_playlist_id: playlist.id }).match(owner)
    .eq("resource_id", resourceId).eq("curriculum_node_id", topicId);
  const write = topic.hasLink
    ? topic.playlistId ? base.eq("youtube_playlist_id", topic.playlistId) : base.is("youtube_playlist_id", null)
    : table.insert({ ...owner, resource_id: resourceId, curriculum_node_id: topicId, youtube_playlist_id: playlist.id });
  const result = await write.select("id").maybeSingle();
  if (result.error?.code === "23505" || (!result.error && !result.data)) throw new Error("Konu bağlantısı değişti. Mevcut playlist korunuyor.");
  if (result.error) throw result.error;
  return playlist.id as string;
}

export async function syncManagedPlaylist(scope: ResourceManagementScope, resourceId: string, playlistId: string) {
  await ownedResource(scope, resourceId);
  const { data, error } = await supabase.from("topic_resource_links").select("id")
    .eq("user_id", scope.userId).eq("exam_profile_id", scope.profileId)
    .eq("resource_id", resourceId).eq("youtube_playlist_id", playlistId).limit(1).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Playlistin kaynak bağlantısı doğrulanamadı.");
  try {
    await callAppApi(`/youtube-playlists/${encodeURIComponent(playlistId)}/sync`, { method: "POST", expectedUserId: scope.userId });
  } catch (error) {
    if (error instanceof AppApiError && error.code === "YOUTUBE_API_KEY_MISSING") {
      throw new Error("Video listesini almak için sunucuda YouTube API erişimi gerekli.");
    }
    throw error;
  }
}
