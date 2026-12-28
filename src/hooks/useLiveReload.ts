/**
 * Reload a screen when the runtime announces a change (/api/events), instead
 * of asking on a timer. Bursts are folded into one reload; a reconnect or the
 * app coming back to the front reloads too, since changes meanwhile were missed.
 */
import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { onRuntimeEvent, onRuntimeReconnect } from "../lib/runtimeEvents";

export function useLiveReload(events: string[], reload: () => unknown, accept?: (data: unknown) => boolean, key: unknown[] = []) {
  const reloadRef = useRef(reload);
  reloadRef.current = reload;
  const acceptRef = useRef(accept);
  acceptRef.current = accept;

  useEffect(() => {
    let queued: ReturnType<typeof setTimeout> | null = null;
    const soon = () => {
      if (queued) return;
      queued = setTimeout(() => { queued = null; void reloadRef.current(); }, 300);
    };
    const stops = events.map((type) => onRuntimeEvent(type, (data) => { if (!acceptRef.current || acceptRef.current(data)) soon(); }));
    const stopReconnect = onRuntimeReconnect(soon);
    const app = AppState.addEventListener("change", (s) => { if (s === "active") soon(); });
    return () => { if (queued) clearTimeout(queued); stops.forEach((stop) => stop()); stopReconnect(); app.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events.join(","), ...key]);
}
