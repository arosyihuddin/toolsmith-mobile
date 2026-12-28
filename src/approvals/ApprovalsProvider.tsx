/**
 * One shared approvals feed for the whole app (badge, notification centre,
 * Overview card, global modal), like toolsmith-console's approvals store.
 * The runtime announces approvals on its event stream (read with XHR, see
 * lib/runtimeEvents), so the feed reloads when one is created or decided
 * instead of polling.
 *
 * New pending requests (not seen in the first load) are queued for the
 * global approval modal, mirroring the console's toast logic.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { useSession } from "../session/SessionProvider";
import { approvalsApi } from "../shared/api";
import { onRuntimeEvent, onRuntimeReconnect } from "../lib/runtimeEvents";
import type { Approval, ApprovalDecision } from "../shared/types";


interface ApprovalsValue {
  items: Approval[];
  pending: Approval[];
  loaded: boolean;
  error: string | null;
  /** New requests waiting to be shown in the global modal (oldest first). */
  incoming: Approval[];
  dismissIncoming: (id: string) => void;
  decide: (id: string, decision: ApprovalDecision) => Promise<void>;
  clearHistory: () => Promise<void>;
  reload: () => Promise<void>;
}

const ApprovalsContext = createContext<ApprovalsValue | null>(null);

export function ApprovalsProvider({ children }: { children: ReactNode }) {
  const { instanceId, phase } = useSession();
  const [items, setItems] = useState<Approval[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [incoming, setIncoming] = useState<Approval[]>([]);
  const seen = useRef<Set<string> | null>(null);
  const active = phase === "ready" && !!instanceId;

  const load = useCallback(async () => {
    try {
      const list = await approvalsApi.list();
      setItems(list);
      setError(null);
      if (!seen.current) {
        // First load sets the baseline: only genuinely new requests pop up.
        seen.current = new Set(list.map((a) => a.id));
      } else {
        const fresh = list.filter((a) => a.status === "pending" && !seen.current!.has(a.id));
        fresh.forEach((a) => seen.current!.add(a.id));
        if (fresh.length) setIncoming((q) => [...q, ...fresh]);
      }
      // Drop queued popups that were decided elsewhere.
      setIncoming((q) => q.filter((a) => list.some((x) => x.id === a.id && x.status === "pending")));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat approval");
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    seen.current = null;
    setItems([]);
    setIncoming([]);
    setLoaded(false);
    if (!active) return;
    void load();
    const reload = () => void load();
    const stops = ["approval.created", "approval.updated", "approval.cleared"].map((type) => onRuntimeEvent(type, reload));
    // Back from the background or after a dropped stream: catch up on what was missed.
    const stopReconnect = onRuntimeReconnect(reload);
    const sub = AppState.addEventListener("change", (state) => { if (state === "active") reload(); });
    return () => { stops.forEach((stop) => stop()); stopReconnect(); sub.remove(); };
  }, [active, instanceId, load]);

  const decide = useCallback(async (id: string, decision: ApprovalDecision) => {
    await approvalsApi.decide(id, decision);
    setIncoming((q) => q.filter((a) => a.id !== id));
    setItems((list) => list.map((a) => (a.id === id ? { ...a, status: decision === "approve" ? "approved" : "denied", updatedAt: new Date().toISOString() } : a)));
    void load();
  }, [load]);

  const clearHistory = useCallback(async () => { await approvalsApi.clear(); await load(); }, [load]);
  const dismissIncoming = useCallback((id: string) => setIncoming((q) => q.filter((a) => a.id !== id)), []);

  const value = useMemo<ApprovalsValue>(() => ({
    items,
    pending: items.filter((a) => a.status === "pending"),
    loaded,
    error,
    incoming,
    dismissIncoming,
    decide,
    clearHistory,
    reload: load,
  }), [items, loaded, error, incoming, dismissIncoming, decide, clearHistory, load]);

  return <ApprovalsContext.Provider value={value}>{children}</ApprovalsContext.Provider>;
}

export function useApprovals(): ApprovalsValue {
  const value = useContext(ApprovalsContext);
  if (!value) throw new Error("useApprovals must be used inside ApprovalsProvider");
  return value;
}
