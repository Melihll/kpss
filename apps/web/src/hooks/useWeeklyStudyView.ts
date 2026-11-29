import { createContext, useCallback, useContext, useEffect, useSyncExternalStore } from "react";
import { AppApiError, callAppApi } from "../lib/app-api";
import { istanbulCalendarDay } from "../lib/exam-countdown";
import type { WeeklyStudyView } from "../lib/weekly-study-view";

type Snapshot = { data: WeeklyStudyView | null; ownerId?: string; loading: boolean; error: string | null };
type Entry = {
  snapshot: Snapshot;
  fetchedAt: number;
  pending?: Promise<void>;
  listeners: Set<() => void>;
};
const EMPTY: Snapshot = { data: null, loading: true, error: null };
const FRESH_MS = 45_000;

// One store per signed-in owner and active exam profile. No browser storage or shared HTTP cache.
export function createWeeklyStudyStore(ownerId: string, profileId: string) {
  const entries = new Map<string, Entry>();
  let revision = 0;
  function entry(week: string) {
    let value = entries.get(week);
    if (value) return value;
    if (entries.size >= 6) {
      const unused = [...entries].find(([, item]) => !item.listeners.size && !item.pending);
      if (unused) entries.delete(unused[0]);
    }
    value = { snapshot: EMPTY, fetchedAt: 0, listeners: new Set() };
    entries.set(week, value);
    return value;
  }
  function publish(item: Entry, value: Snapshot) {
    if (item.snapshot === value) return;
    item.snapshot = value;
    item.listeners.forEach(notify => notify());
  }
  function read(week: string, force = false): Promise<void> {
    const item = entry(week);
    if (item.pending) return item.pending;
    const sameDay = item.snapshot.data?.today === istanbulCalendarDay();
    if (!force && sameDay && Date.now() - item.fetchedAt < FRESH_MS) return Promise.resolve();
    if (!sameDay || item.snapshot.error) publish(item, EMPTY);
    const attempt = revision;
    const query = new URLSearchParams({ profileId });
    if (week) query.set("weekStart", week);
    item.pending = callAppApi<WeeklyStudyView>(`/week/view?${query}`, { method: "GET", expectedUserId: ownerId })
      .then(data => {
        if (attempt !== revision) return;
        if (data.contractVersion !== "weekly-study-view-v1" || data.weekStart !== (week || data.currentWeek)
          || data.profileId !== profileId) {
          throw new AppApiError("WEEK_VIEW_UNAVAILABLE", "Haftalık veri doğrulanamadı.");
        }
        item.fetchedAt = Date.now();
        publish(item, { data, ownerId, loading: false, error: null });
      })
      .catch(error => {
        if (attempt !== revision) return;
        publish(item, { data: null, loading: false, error: error instanceof AppApiError ? error.code : "WEEK_VIEW_FAILED" });
      })
      .finally(() => { if (attempt === revision) item.pending = undefined; });
    return item.pending;
  }
  return {
    read,
    snapshot: (week: string) => entries.get(week)?.snapshot ?? EMPTY,
    subscribe(week: string, notify: () => void) {
      const item = entry(week);
      item.listeners.add(notify);
      return () => { item.listeners.delete(notify); };
    },
    invalidate() {
      revision++;
      for (const item of entries.values()) {
        item.pending = undefined;
        item.fetchedAt = 0;
        publish(item, EMPTY);
      }
    },
    refreshActive(force = false) {
      for (const [week, item] of entries) if (item.listeners.size) void read(week, force);
    },
  };
}

export const WeeklyStudyScope = createContext<ReturnType<typeof createWeeklyStudyStore> | null>(null);

export function useWeeklyStudyView(week?: string) {
  const store = useContext(WeeklyStudyScope);
  const key = week ?? "";
  const subscribe = useCallback((notify: () => void) => store?.subscribe(key, notify) ?? (() => undefined), [store, key]);
  const snapshot = useCallback(() => store?.snapshot(key) ?? EMPTY, [store, key]);
  const state = useSyncExternalStore(subscribe, snapshot, () => EMPTY);
  useEffect(() => { void store?.read(key); }, [store, key]);
  const retry = useCallback(() => store?.read(key, true), [store, key]);
  return { ...state, retry };
}
