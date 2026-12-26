/**
 * Mobile counterpart of toolsmith-console/src/lib/api/runtime-url.ts.
 * Same exports. The web console routes `/api/*` through its own proxy; the
 * mobile app is its own console, so `/api/*` goes straight to the active
 * runtime instance.
 */
import { getRuntime } from "./connection";

/** Kept for API compatibility with the console; the instances provider owns selection. */
export function setStoredActiveInstance(_id: string | null): void {}

/** Absolute URL for a runtime path such as `/api/approvals`. */
export function runtimeUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  const runtime = getRuntime();
  if (!runtime) throw new Error("Belum ada instance yang dipilih.");
  return runtime.baseUrl + url;
}

/** WebSocket URL for a runtime path (used by the terminal). */
export function socketUrl(url: string): string {
  return runtimeUrl(url).replace(/^http/i, "ws");
}
