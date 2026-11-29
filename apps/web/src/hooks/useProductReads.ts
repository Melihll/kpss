import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from "react";

type Snapshot<T> = { data: T | null; error: boolean };
const EMPTY: Snapshot<never> = { data: null, error: false };
type Entry = {
  snapshot: Snapshot<unknown>;
  listeners: Set<() => void>;
  expiresAt: number;
  revision: number;
  pending?: Promise<void>;
  load?: () => Promise<unknown>;
};

export function createProductReads() {
  const entries = new Map<string, Entry>();
  const entry = (key: string) => {
    const existing = entries.get(key);
    if (existing) return existing;
    const value: Entry = { snapshot: EMPTY, listeners: new Set(), expiresAt: 0, revision: 0 };
    entries.set(key, value);
    return value;
  };
  const publish = (item: Entry, snapshot: Snapshot<unknown>) => {
    item.snapshot = snapshot;
    item.listeners.forEach(notify => notify());
  };
  function read<T>(key: string, load: () => Promise<T>, force = false): Promise<void> {
    const item = entry(key);
    if (item.pending) return item.pending;
    if (!force && item.expiresAt > Date.now()) return Promise.resolve();
    const revision = item.revision;
    item.load = load;
    item.pending = Promise.resolve().then(load).then(data => {
      if (item.revision !== revision) return;
      item.expiresAt = Date.now() + 60_000;
      publish(item, { data, error: false });
    }).catch(() => {
      if (item.revision !== revision) return;
      item.expiresAt = 0;
      publish(item, { data: item.snapshot.data, error: true });
    }).finally(() => { if (item.revision === revision) item.pending = undefined; });
    return item.pending;
  }
  return {
    read,
    snapshot<T>(key: string) { return (entries.get(key)?.snapshot ?? EMPTY) as Snapshot<T>; },
    subscribe(key: string, notify: () => void) {
      const item = entry(key);
      item.listeners.add(notify);
      return () => { item.listeners.delete(notify); };
    },
    invalidate(matches: (key: string) => boolean = () => true) {
      for (const [key, item] of entries) {
        if (!matches(key)) continue;
        item.revision++;
        item.pending = undefined;
        item.expiresAt = 0;
        if (item.listeners.size && item.load) void read(key, item.load);
      }
    },
  };
}

export type ProductScope = {
  userId: string;
  profileId: string;
  examDate: string | null;
  reads: ReturnType<typeof createProductReads>;
};
export const ProductReadScope = createContext<ProductScope | null>(null);
export const useProductReadScope = () => useContext(ProductReadScope);

export function useProductRead<T>(key: string, load: () => Promise<T>, enabled = true) {
  const scope = useProductReadScope();
  const local = useMemo(createProductReads, []);
  const store = scope?.reads ?? local;
  const subscribe = useCallback((notify: () => void) => enabled ? store.subscribe(key, notify) : () => undefined, [enabled, store, key]);
  const getSnapshot = useCallback(() => store.snapshot<T>(key), [store, key]);
  const state = useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);
  const retry = useCallback(() => enabled ? store.read(key, load, true) : Promise.resolve(), [enabled, store, key, load]);
  useEffect(() => { if (enabled) void store.read(key, load); }, [enabled, store, key, load]);
  useEffect(() => {
    if (!enabled || scope) return;
    const refresh = () => void retry();
    window.addEventListener("kpss:execution-changed", refresh);
    return () => window.removeEventListener("kpss:execution-changed", refresh);
  }, [enabled, retry, scope]);
  return { ...state, loading: state.data === null && !state.error, retry };
}
