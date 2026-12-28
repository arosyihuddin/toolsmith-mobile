import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { watchRuntimeTopic } from "../lib/runtimeEvents";
import { errorMessage } from "../shared/http";

export interface ResourceOptions<T> {
  /** Poll every this many ms. With `watch`, only when the runtime cannot push. */
  intervalMs?: number;
  /**
   * A GET route the runtime pushes while this screen is open (the same route
   * `load` reads). With `select`, the pushed JSON is used as is; without it,
   * a push only means "changed" and `load` runs again.
   */
  watch?: { topic: string; select?: (raw: unknown) => T };
}

/** Loads data, exposes pull-to-refresh and error state. Re-runs when `key` changes. */
export function useResource<T>(load: () => Promise<T>, key: unknown[] = [], options: ResourceOptions<T> = {}) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const loadRef = useRef(load);
  loadRef.current = load;
  const selectRef = useRef(options.watch?.select);
  selectRef.current = options.watch?.select;

  const run = useCallback(async (mode: "initial" | "refresh" | "silent") => {
    if (mode === "refresh") setRefreshing(true);
    try {
      setData(await loadRef.current());
      setError(null);
    } catch (e) {
      setError(errorMessage(e, "Gagal memuat data"));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const topic = options.watch?.topic;
  useEffect(() => {
    setLoading(true);
    void run("initial");
    let timer: ReturnType<typeof setInterval> | null = null;
    const poll = (on: boolean) => {
      if (on && options.intervalMs && !timer) timer = setInterval(() => void run("silent"), options.intervalMs);
      if (!on && timer) { clearInterval(timer); timer = null; }
    };
    if (!topic) {
      poll(true);
      return () => poll(false);
    }
    // The first push is the value `load` just read; only later ones mean "changed".
    let first = true;
    const stop = watchRuntimeTopic(topic, (raw) => {
      const select = selectRef.current;
      const initial = first;
      first = false;
      if (!select) { if (!initial) void run("silent"); return; }
      try { setData(select(raw)); setError(null); setLoading(false); } catch { void run("silent"); }
    }, poll);
    return () => { stop(); poll(false); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...key, topic]);

  return { data, error, loading, refreshing, refresh: () => run("refresh"), reload: () => run("silent"), setData };
}

/**
 * For screens that load on their own: `onPush` gets the route's JSON when the
 * runtime pushes it; `poll` runs every `intervalMs` only when it cannot.
 * A null topic watches nothing.
 */
export function useWatch(topic: string | null, onPush: (raw: unknown) => void, poll: () => unknown, intervalMs: number) {
  const pushRef = useRef(onPush);
  pushRef.current = onPush;
  const pollRef = useRef(poll);
  pollRef.current = poll;
  useEffect(() => {
    if (!topic) return;
    let timer: ReturnType<typeof setInterval> | null = null;
    const fallback = (on: boolean) => {
      if (on && !timer) timer = setInterval(() => { if (AppState.currentState === "active") void pollRef.current(); }, intervalMs);
      if (!on && timer) { clearInterval(timer); timer = null; }
    };
    const stop = watchRuntimeTopic(topic, (raw) => pushRef.current(raw), fallback);
    return () => { stop(); fallback(false); };
  }, [topic, intervalMs]);
}
