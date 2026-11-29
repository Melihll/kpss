import { useAuth } from "../auth/AuthContext";
import { useResourceInspection } from "../hooks/useResourceInspection";
import type { ResourceForecast } from "../lib/roadmap";
import { ResourceInspectionPanel } from "./ResourceInspectionPanel";
import { useEffect, useState } from "react";
import { readManagementPlaylistTopics, type ResourceIdentity, type ResourceManagementScope } from "../lib/resource-management";
import { ResourceIdentityForm, ResourcePlaylistLinkForm, ResourcePlaylistSync } from "./ResourceManagement";
import { useVideoSelfReports } from "../hooks/useVideoSelfReports";
import { ResourceProgressPanel } from "./ResourceProgressDrawer";

export interface ResourceInspectionDrawerProps {
  resource: ResourceForecast | null;
  subjectName?: string;
  subjectWeeklyMinutes?: number;
  initialTab: "page" | "video" | "progress";
  onClose: () => void;
  managementScope?: ResourceManagementScope;
  onResourceEdited?: (resourceId: string, identity: ResourceIdentity) => void;
  onResourceCopied?: (subjectId: string) => void;
  onMaterialChanged?: () => void;
}
export function ResourceInspectionDrawer(props: ResourceInspectionDrawerProps) {
  const { user } = useAuth();
  // Unmounting drops all records and draft state. A new user never inherits a panel.
  return props.resource && user ? <LoadedInspection key={JSON.stringify([user.id, props.managementScope?.profileId, props.resource.resourceId])} {...props} resource={props.resource} userId={user.id} /> : null;
}
function LoadedInspection({ resource, userId, managementScope, onResourceEdited, onResourceCopied, onMaterialChanged, ...props }: ResourceInspectionDrawerProps & { resource: ResourceForecast; userId: string }) {
  const reads = useResourceInspection(resource.resourceId, userId);
  const identityFailed = reads.page.status === "identity-mismatch" || reads.catalog.status === "identity-mismatch";
  const scope = !identityFailed && managementScope?.userId === userId ? managementScope : undefined;
  const canReadReports = Boolean(scope && reads.catalog.status === "ready" && reads.catalog.data.playlists.some(playlist => playlist.videos.length));
  const selfReports = useVideoSelfReports(canReadReports ? resource.resourceId : undefined,
    canReadReports ? userId : undefined, scope?.profileId);
  const managementKey = scope?.profileId;
  const [linkRevision, setLinkRevision] = useState(0);
  const [topics, setTopics] = useState<Awaited<ReturnType<typeof readManagementPlaylistTopics>>>();
  const [topicsError, setTopicsError] = useState(false);
  useEffect(() => {
    if (!managementKey) return;
    let active = true;
    setTopics(undefined); setTopicsError(false);
    void readManagementPlaylistTopics({ userId, profileId: managementKey }, resource.resourceId)
      .then(value => { if (active) setTopics(value); })
      .catch(() => { if (active) setTopicsError(true); });
    return () => { active = false; };
  }, [linkRevision, managementKey, resource.resourceId, userId]);
  const materialChanged = () => { reads.retry(); onMaterialChanged?.(); };
  return <ResourceInspectionPanel key={identityFailed ? "invalid" : "verified"} {...props} resource={resource} pageState={reads.page} catalogState={reads.catalog} onRetry={reads.retry}
    overviewAction={scope && onResourceEdited && <EditResource key={managementKey} scope={scope} resource={resource} onCopied={onResourceCopied} onEdited={identity => onResourceEdited(resource.resourceId, identity)} />}
    playlistAction={scope && <ResourcePlaylistLinkForm key={managementKey} scope={scope} resourceId={resource.resourceId}
      topics={topics} topicsError={topicsError} onLinked={() => { setLinkRevision(value => value + 1); materialChanged(); }} />}
    playlistTopics={scope ? topics : undefined}
    catalogAction={scope && ((id) => <ResourcePlaylistSync scope={scope} resourceId={resource.resourceId} playlistId={id} onSynced={materialChanged} />)}
    pageAction={scope && reads.page.status === "ready" && resource.resourceType !== "video_course" &&
      <div className="rdi-book-edit">
        <ResourceProgressPanel compact positionOnly positionLabels resource={resource} progress={reads.page.data} expectedUserId={scope.userId} expectedProfileId={scope.profileId} onSaved={materialChanged} />
      </div>}
    selfReports={canReadReports ? selfReports : undefined}
  />;
}

function EditResource({ scope, resource, onEdited, onCopied }: { scope: ResourceManagementScope; resource: ResourceForecast; onEdited: (identity: ResourceIdentity) => void; onCopied?: (subjectId: string) => void }) {
  const [editing, setEditing] = useState<"identity" | "copy" | null>(null);
  const [saved, setSaved] = useState(false);
  const identity = { name: resource.resourceName, publisher: resource.publisher ?? null };
  return <div className="resource-management-action">
    {editing === "identity" ? <ResourceIdentityForm scope={scope} resource={{ id: resource.resourceId, ...identity }}
      onCancel={() => setEditing(null)} onEdited={value => { onEdited(value); setEditing(null); setSaved(true); }} /> :
      editing === "copy" ? <ResourceIdentityForm scope={scope} copy={{ ...identity, resourceType: resource.resourceType }} onCancel={() => setEditing(null)} onCreated={onCopied} /> :
      <div>
        <button type="button" className="rdi-button" onClick={() => { setSaved(false); setEditing("identity"); }}>Adı ve yayıncıyı düzenle</button>
        {onCopied && <details className="rdi-disclosure rdi-resource-settings">
          <summary>Diğer işlemler</summary>
          <button type="button" className="rdi-text-button" onClick={() => { setSaved(false); setEditing("copy"); }}>Başka derse kopyala</button>
        </details>}
      </div>}
    {saved && <p className="resource-management-notice" role="status">Kaynak bilgileri güncellendi.</p>}
  </div>;
}
