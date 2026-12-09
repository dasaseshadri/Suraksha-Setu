// Small data hooks for the volunteer screens: load once per key, keep the old data on screen while a reload runs, and run edits.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ApiError } from './api';

type Settled<T> = { key: string; ok: true; data: T } | { key: string; ok: false; error: ApiError };
export type Load<T> =
  | { status: 'loading'; reload: () => void }
  | { status: 'error'; error: ApiError; reload: () => void }
  | { status: 'ready'; data: T; reload: () => void; stale: boolean };

/**
 * Loads `load()` whenever `key` changes. `reload()` refetches without blanking the screen. With `keepPrevious`, a key change keeps
 * showing the last result (`stale: true`) until the new one arrives, so a filtered table does not flash empty on every keystroke.
 */
export function useLoad<T>(load: () => Promise<T>, key: string, { keepPrevious = false } = {}): Load<T> {
  const [tick, setTick] = useState(0);
  const [settled, setSettled] = useState<Settled<T> | null>(null);
  const latest = useRef(load);
  useEffect(() => { latest.current = load; });
  useEffect(() => {
    let live = true;
    latest.current().then(
      data => live && setSettled({ key, ok: true, data }),
      error => live && setSettled({ key, ok: false, error: error instanceof ApiError ? error : new ApiError(0, 'network') }));
    return () => { live = false; };
  }, [key, tick]);
  const reload = useCallback(() => setTick(n => n + 1), []);
  if (settled?.ok && settled.key !== key && keepPrevious) return { status: 'ready', data: settled.data, reload, stale: true };
  if (!settled || settled.key !== key) return { status: 'loading', reload };
  return settled.ok ? { status: 'ready', data: settled.data, reload, stale: false } : { status: 'error', error: settled.error, reload };
}

/** Runs an edit: `run(() => api.x())` resolves true on success. A 401 signs the volunteer out; any other error is kept in `error`. */
export function useAction(onAuthLost: () => void, after: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async (fn: () => Promise<unknown>) => {
    setBusy(true); setError(null);
    try { await fn(); after(); return true; }
    catch (e) {
      if (e instanceof ApiError && e.status === 401) onAuthLost();
      else setError(e instanceof ApiError ? e.code : 'error');
      return false;
    } finally { setBusy(false); }
  }, [onAuthLost, after]);
  return { run, busy, error, clear: () => setError(null) };
}

export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    cb => { const m = matchMedia(query); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); },
    () => matchMedia(query).matches);
}
