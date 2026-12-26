import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "../shared/http";

/** Loads data, exposes pull-to-refresh and error state. Re-runs when `key` changes. */
export function useResource<T>(load: () => Promise<T>, key: unknown[] = [], options: { intervalMs?: number } = {}) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const loadRef = useRef(load);
  loadRef.current = load;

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

  useEffect(() => {
    setLoading(true);
    void run("initial");
    if (!options.intervalMs) return;
    const timer = setInterval(() => void run("silent"), options.intervalMs);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, key);

  return { data, error, loading, refreshing, refresh: () => run("refresh"), reload: () => run("silent"), setData };
}
