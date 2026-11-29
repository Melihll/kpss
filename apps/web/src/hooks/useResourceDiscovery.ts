import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import type { ResourceManagementScope } from "../lib/resource-management";
import {
  DISPLAYABLE_RESOURCE_TYPES,
  type DiscoveredResource,
} from "../lib/resource-discovery";
import { supabase } from "../lib/supabase";

interface ResourceRow {
  id: string;
  subject_id: string;
  name: string;
  publisher: string | null;
  resource_type: string;
  status: string;
  subjects: { name: string } | null;
}

export function useResourceDiscovery() {
  const userId = useAuth().user?.id;
  const current = useRef(0);
  const [scope, setScope] = useState<ResourceManagementScope | null>(null);
  const [resources, setResources] = useState<DiscoveredResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    const request = ++current.current;
    setLoading(true);
    try {
      if (!userId) return;

      const { data: profile, error: profileError } = await supabase
        .from("exam_profiles")
        .select("id")
        .eq("user_id", userId)
        .eq("status", "active")
        .maybeSingle();
      if (profileError) throw profileError;
      if (request !== current.current) return;
      if (!profile) {
        setScope(null);
        setResources([]);
        setError(false);
        return;
      }

      const { data, error: resourcesError } = await supabase
        .from("resources")
        .select("id,subject_id,name,publisher,resource_type,status,subjects(name)")
        .eq("user_id", userId)
        .eq("exam_profile_id", profile.id)
        .eq("status", "active")
        .in("resource_type", [...DISPLAYABLE_RESOURCE_TYPES])
        .order("created_at", { ascending: true });
      if (resourcesError) throw resourcesError;

      if (request !== current.current) return;
      setScope({ userId, profileId: profile.id });
      setResources(((data ?? []) as unknown as ResourceRow[]).map((resource) => ({
        resourceId: resource.id,
        subjectId: resource.subject_id,
        subjectName: resource.subjects?.name,
        resourceName: resource.name,
        publisher: resource.publisher,
        resourceType: resource.resource_type,
        status: resource.status,
      })));
      setError(false);
    } catch (caught) {
      if (request !== current.current) return;
      setScope(null);
      console.error("RESOURCE_DISCOVERY_FAILED", caught);
      setError(true);
    } finally {
      if (request === current.current) setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void load();
    const change = () => { setScope(null); void load(); };
    window.addEventListener("kpss:profile-changed", change);
    return () => { current.current++; window.removeEventListener("kpss:profile-changed", change); };
  }, [load]);

  const activeScope = scope && scope.userId === userId ? scope : null;
  return { resources: activeScope ? resources : [], scope: activeScope, loading, error, retry: load };
}
