/**
 * One shared live connection to the active runtime's event stream
 * (/api/events), so screens react to changes instead of asking on a timer.
 * React Native has no EventSource and the runtime needs the Bearer token, so
 * it is read with an XMLHttpRequest, like the log stream. The connection is
 * opened while anyone listens and the app is in the foreground, closed
 * otherwise, and reopened with backoff when it drops.
 */
import { AppState, type AppStateStatus } from "react-native";
import { authHeaders, getRuntime } from "../shared/connection";
import { runtimeUrl } from "../shared/runtime-url";

type Handler = (data: unknown) => void;
const handlers = new Map<string, Set<Handler>>();
const reconnectListeners = new Set<() => void>();
let xhr: XMLHttpRequest | null = null;
let baseUrl = "";
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let delay = 1_000;
let opened = false;
let appState: AppStateStatus = (AppState.currentState as AppStateStatus | null) ?? "active";

const RECYCLE_AT = 2_000_000;

function listening() {
  for (const set of handlers.values()) if (set.size) return true;
  return false;
}

function close() {
  if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
  if (xhr) { const current = xhr; xhr = null; current.abort(); }
}

function schedule() {
  if (retryTimer || !listening() || appState !== "active") return;
  retryTimer = setTimeout(() => { retryTimer = null; open(); }, delay);
  delay = Math.min(delay * 2, 60_000);
}

function dispatch(block: string) {
  let event = "message";
  const data: string[] = [];
  for (const line of block.split("\n")) {
    if (line.startsWith("event:")) event = line.slice(6).trim();
    else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
  }
  const set = handlers.get(event);
  if (!set?.size) return;
  let payload: unknown = {};
  try { payload = data.length ? JSON.parse(data.join("\n")) : {}; } catch { /* keep {} */ }
  for (const handler of set) handler(payload);
}

function open() {
  if (xhr || !listening() || appState !== "active") return;
  const runtime = getRuntime();
  if (!runtime) return;
  baseUrl = runtime.baseUrl;
  const request = new XMLHttpRequest();
  xhr = request;
  let offset = 0;
  let buffer = "";
  const consume = () => {
    const text = request.responseText ?? "";
    if (text.length <= offset) return;
    if (!opened) {
      opened = true;
      delay = 1_000;
      // Back after a gap: whatever changed meanwhile was not announced.
      for (const listener of reconnectListeners) listener();
    }
    buffer += text.slice(offset);
    offset = text.length;
    let end: number;
    while ((end = buffer.indexOf("\n\n")) >= 0) {
      const block = buffer.slice(0, end).replace(/\r/g, "");
      buffer = buffer.slice(end + 2);
      dispatch(block);
    }
    // responseText keeps every byte; start over before it grows large.
    if (offset > RECYCLE_AT && xhr === request) { close(); open(); }
  };
  request.open("GET", runtimeUrl("/api/events"));
  for (const [k, v] of Object.entries(authHeaders())) request.setRequestHeader(k, v);
  request.setRequestHeader("accept", "text/event-stream");
  request.onprogress = consume;
  request.onreadystatechange = () => {
    if (request.readyState === 3) consume();
    if (request.readyState === 4 && xhr === request) { xhr = null; opened = false; schedule(); }
  };
  request.onerror = () => { if (xhr === request) { xhr = null; opened = false; schedule(); } };
  request.send();
}

AppState.addEventListener("change", (next) => {
  appState = next;
  if (next === "active") { delay = 1_000; open(); }
  else close();
});

/** Listen for one event type; returns the unsubscribe function. */
export function onRuntimeEvent(type: string, handler: Handler): () => void {
  let set = handlers.get(type);
  if (!set) handlers.set(type, (set = new Set()));
  set.add(handler);
  // Switched to another instance since the stream opened: reconnect there.
  if (xhr && getRuntime()?.baseUrl !== baseUrl) close();
  open();
  return () => {
    set!.delete(handler);
    if (!listening()) close();
  };
}

/** Called when the stream comes back after a drop, so screens can catch up. */
export function onRuntimeReconnect(listener: () => void): () => void {
  reconnectListeners.add(listener);
  return () => { reconnectListeners.delete(listener); };
}
