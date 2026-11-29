import { useEffect, useState } from "react";
import { readVideoSelfReports } from "../lib/video-self-report";

type Reports = Awaited<ReturnType<typeof readVideoSelfReports>>;
export function useVideoSelfReports(resourceId?: string, userId?: string, profileId?: string) {
  const key = JSON.stringify([resourceId, userId, profileId]);
  const [state, setState] = useState<{ key: string; data: Reports | null; error: boolean }>();
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!resourceId || !userId) return;
    let alive = true;
    const refresh = () => {
      setState(undefined);
      void readVideoSelfReports(resourceId, userId, profileId).then(
        data => { if (alive) setState({ key, data, error: false }); },
        () => { if (alive) setState({ key, data: null, error: true }); },
      );
    };
    const profileChanged = () => { alive = false; setState(undefined); setRevision(value => value + 1); };
    refresh();
    window.addEventListener("kpss:profile-changed", profileChanged);
    return () => { alive = false; window.removeEventListener("kpss:profile-changed", profileChanged); };
  }, [resourceId, userId, profileId, key, revision]);
  const current = state?.key === key ? state : null;
  return { data: current?.data ?? null, error: current?.error ?? false, reload: () => setRevision(value => value + 1) };
}
