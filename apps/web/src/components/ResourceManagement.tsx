import { useEffect, useRef, useState, type FormEvent } from "react";
import { RESOURCE_TYPE_LABELS } from "../lib/roadmap";
import { DISPLAYABLE_RESOURCE_TYPES } from "../lib/resource-discovery";
import {
  attachManagedPlaylist, createManagedResource, editManagedResource, type readManagementPlaylistTopics,
  readManagementSubjects, syncManagedPlaylist, type ResourceIdentity, type ResourceManagementScope,
} from "../lib/resource-management";

export function ResourceIdentityForm({ scope, initialSubjectId, resource, copy, onCancel, onCreated, onEdited }: {
  scope: ResourceManagementScope;
  initialSubjectId?: string;
  resource?: ResourceIdentity & { id: string };
  copy?: ResourceIdentity & { resourceType?: string | null };
  onCancel: () => void;
  onCreated?: (subjectId: string) => void;
  onEdited?: (identity: ResourceIdentity) => void;
}) {
  const [subjects, setSubjects] = useState<Awaited<ReturnType<typeof readManagementSubjects>>>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const { userId, profileId } = scope;
  useEffect(() => {
    if (resource) return;
    let active = true;
    readManagementSubjects({ userId, profileId }).then(value => {
      if (active) setSubjects(value);
    }).catch(() => {
      if (active) setError("Aktif dersler yüklenemedi.");
    });
    return () => { active = false; };
  }, [profileId, resource, userId]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    const values = new FormData(event.currentTarget);
    const identity = { name: String(values.get("name") ?? ""), publisher: String(values.get("publisher") ?? "") };
    saving.current = true; setBusy(true); setError("");
    try {
      if (resource) onEdited?.(await editManagedResource(scope, resource.id, identity));
      else {
        const subjectId = String(values.get("subject") ?? "");
        const resourceType = DISPLAYABLE_RESOURCE_TYPES.find(type => type === values.get("type"));
        if (!resourceType) throw new Error("Kaynak türünü seç.");
        await createManagedResource(scope, { ...identity, resourceType, subjectId });
        onCreated?.(subjectId);
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Kaynak kaydedilemedi. Alanları kontrol edip yeniden dene.");
    } finally {
      saving.current = false; setBusy(false);
    }
  }

  const isCreate = !resource;
  return <form className="rdi-draft resource-management-form" aria-label={isCreate ? "Yeni kaynak" : "Kaynak bilgileri"} onSubmit={event => void submit(event)}>
    <label>Kaynak adı<input name="name" defaultValue={(resource ?? copy)?.name} maxLength={200} required disabled={busy} /></label>
    <label>Yayıncı<input name="publisher" defaultValue={(resource ?? copy)?.publisher ?? ""} maxLength={160} disabled={busy} /></label>
    {isCreate && <>
      {copy && <p className="rdi-note rdi-caption">Yeni ders için bir kaynak açılır. Eski kaynağın görevi, playlisti ve ilerlemesi kendi kaydında kalır.</p>}
      <label>Ders<select name="subject" defaultValue={initialSubjectId} required disabled={busy || !subjects?.length} key={subjects ? "ready" : "loading"}>
        {!subjects?.length && <option value="">{subjects ? "Aktif ders yok" : "Dersler yükleniyor"}</option>}
        {subjects?.map(subject => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
      </select></label>
      <label>Kaynak türü<select name="type" defaultValue={copy?.resourceType ?? "book"} disabled={busy}>
        {DISPLAYABLE_RESOURCE_TYPES.map(type => <option key={type} value={type}>{RESOURCE_TYPE_LABELS[type]}</option>)}
      </select></label>
    </>}
    {error && <p role="alert">{error}</p>}
    <div className="rdi-actions">
      <button type="button" className="rdi-button" disabled={busy} onClick={onCancel}>Vazgeç</button>
      <button type="submit" className="rdi-button rdi-primary" disabled={busy || (isCreate && !subjects?.length)}>
        {busy ? "Kaydediliyor" : isCreate ? "Kaynağı ekle" : "Bilgileri kaydet"}
      </button>
    </div>
  </form>;
}

export function ResourcePlaylistLinkForm({ scope, resourceId, topics, topicsError, onLinked }: {
  scope: ResourceManagementScope; resourceId: string;
  topics: Awaited<ReturnType<typeof readManagementPlaylistTopics>> | undefined;
  topicsError: boolean; onLinked: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [topicId, setTopicId] = useState("");
  const saving = useRef(false);

  function toggle() {
    setError(""); setTopicId(""); setOpen(value => !value);
  }
  const selected = topics?.length === 1 ? topics[0] : topics?.find(topic => topic.id === topicId);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current || !selected) return;
    const values = new FormData(event.currentTarget);
    saving.current = true; setBusy(true); setError(""); setNotice("");
    try {
      const id = await attachManagedPlaylist(scope, resourceId, selected.id, String(values.get("playlist")), selected.playlistId);
      try {
        await syncManagedPlaylist(scope, resourceId, id);
        setNotice("Playlist kaydedildi ve video listesi güncellendi.");
      } catch (error) {
        setNotice(error instanceof Error
          ? `Bağlantı kaydedildi. ${error.message} Playlist kartından yeniden deneyebilirsin.`
          : "Bağlantı kaydedildi. Videolar alınamadı, playlist kartından yeniden dene.");
      }
      toggle(); onLinked();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Playlist bağlantısı kaydedilemedi.");
    } finally {
      saving.current = false; setBusy(false);
    }
  }

  return <div className="resource-management-action">
    {!open && <button type="button" className="rdi-button rdi-primary" aria-expanded={open} onClick={() => { setNotice(""); toggle(); }}>
      {topics?.some(topic => topic.playlistId) ? "Playlist düzenle" : "Playlist ekle"}
    </button>}
    {notice && <p className="resource-management-notice" role="status">{notice}</p>}
    {open && <form className="rdi-draft resource-management-form" aria-label="Playlist bağla" onSubmit={event => void submit(event)}>
      <label>Konu<select name="topic" required value={selected?.id ?? ""} onChange={event => setTopicId(event.target.value)} disabled={busy || !topics?.length}>
        <option value="">{topicsError ? "Konular yüklenemedi" : topics ? "Konu seç" : "Konular yükleniyor"}</option>
        {topics?.map(topic => <option key={topic.id} value={topic.id}>
          {topic.name}{topic.playlistId ? " · Playlist bağlı" : ""}
        </option>)}
      </select></label>
      <label>YouTube playlist bağlantısı<input name="playlist" type="url" placeholder="https://www.youtube.com/playlist?list=…" required disabled={busy} /></label>
      {topics?.length === 0 && <p className="rdi-caption rdi-note">Bu ders için uygun konu bulunamadı.</p>}
      {topicsError && <p role="alert">Uygun konular alınamadı. Paneli kapatıp yeniden açabilirsin.</p>}
      {selected?.playlistId && <p className="rdi-caption rdi-note">Yeni bağlantı bu konudaki playlistin yerini alır. Eski video kayıtları silinmez.</p>}
      {error && <p role="alert">{error}</p>}
      <div className="rdi-actions">
        <button type="button" className="rdi-button" disabled={busy} onClick={toggle}>Vazgeç</button>
        <button type="submit" className="rdi-button rdi-primary" disabled={busy || !selected}>
          {busy ? "Playlist hazırlanıyor…" : "Kaydet ve videoları getir"}
        </button>
      </div>
    </form>}
  </div>;
}

export function ResourcePlaylistSync({ scope, resourceId, playlistId, onSynced }: {
  scope: ResourceManagementScope; resourceId: string; playlistId: string; onSynced: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const running = useRef(false);
  async function sync() {
    if (running.current) return;
    running.current = true; setBusy(true); setError("");
    try { await syncManagedPlaylist(scope, resourceId, playlistId); onSynced(); }
    catch (error) { setError(error instanceof Error ? error.message : "Video listesi alınamadı."); }
    finally { running.current = false; setBusy(false); }
  }
  return <div className="rdi-playlist-sync">
    <button type="button" className="rdi-button" disabled={busy} onClick={() => void sync()}>
      {busy ? "Video listesi alınıyor…" : "Video listesini yenile"}
    </button>
    {error && <p role="alert">{error}</p>}
  </div>;
}
