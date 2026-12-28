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
/** Id the runtime gave this connection (stream.ready), for watched topics. */
let streamId: string | null = null;
let appState: AppStateStatus = (AppState.currentState as AppStateStatus | null) ?? "active";

const RECYCLE_AT = 2_000_000;

function listening() {
  for (const set of handlers.values()) if (set.size) return true;
  return false;
}

function close() {
  setStreamId(null);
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
  if (event === "stream.ready") {
    try { setStreamId((JSON.parse(data.join("\n")) as { id: string }).id); } catch { /* keep polling */ }
    return;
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
    if (request.readyState === 4 && xhr === request) { xhr = null; opened = false; setStreamId(null); schedule(); }
  };
  request.onerror = () => { if (xhr === request) { xhr = null; opened = false; setStreamId(null); schedule(); } };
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

/* -------------------------------------------------------------------------- */
/* Watched topics (see the console's lib/api/events.ts): the runtime pushes a  */
/* GET route's result while someone watches it, instead of the app polling.   */
/* -------------------------------------------------------------------------- */

type TopicWatch = {
  topic: string;
  onData: (data: unknown) => void;
  /** true: the runtime cannot push this; the caller polls instead. */
  onFallback: (polling: boolean) => void;
};
const topicWatches = new Set<TopicWatch>();
let pushSupported: boolean | null = null;
let readyTimer: ReturnType<typeof setTimeout> | null = null;
let syncQueued = false;

/** Same canonical form as the runtime: path plus sorted query. */
export function canonicalTopic(topic: string): string {
  const [path, query = ""] = topic.split("?");
  const params = new URLSearchParams(query);
  const sorted = [...params.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const text = new URLSearchParams(sorted).toString();
  return path + (text ? "?" + text : "");
}

function setStreamId(id: string | null) {
  if (streamId === id) return;
  streamId = id;
  if (readyTimer) { clearTimeout(readyTimer); readyTimer = null; }
  if (id) { pushSupported = null; queueSync(); }
}

function setPush(supported: boolean) {
  pushSupported = supported;
  for (const watch of topicWatches) watch.onFallback(!supported);
}

function queueSync() {
  if (syncQueued) return;
  syncQueued = true;
  setTimeout(async () => {
    syncQueued = false;
    const id = streamId;
    if (!id || pushSupported === false) return;
    const topics = [...new Set([...topicWatches].map((w) => w.topic))];
    try {
      const response = await fetch(runtimeUrl("/api/events/watch"), {
        method: "POST",
        headers: { ...authHeaders(), "content-type": "application/json" },
        body: JSON.stringify({ stream: id, topics }),
      });
      if (id !== streamId) return;
      // 404 from an older runtime.
      setPush(response.ok);
    } catch {
      if (id === streamId) setPush(false);
    }
  }, 0);
}

function onTopicData(payload: unknown) {
  const event = payload as { topic?: string; data?: unknown; error?: unknown };
  if (!event.topic || event.error) return;
  for (const watch of topicWatches) if (watch.topic === event.topic) watch.onData(event.data);
}

/**
 * Watch a GET route. `onData` gets the route's JSON whenever it changes;
 * `onFallback(true)` means the runtime cannot push it, so the caller polls.
 */
export function watchRuntimeTopic(topic: string, onData: (data: unknown) => void, onFallback: (polling: boolean) => void): () => void {
  const watch: TopicWatch = { topic: canonicalTopic(topic), onData, onFallback };
  topicWatches.add(watch);
  const off = onRuntimeEvent("watch.data", onTopicData);
  if (pushSupported === false) onFallback(true);
  else if (streamId) queueSync();
  else if (!readyTimer) {
    // Runtimes without topic support never send stream.ready.
    readyTimer = setTimeout(() => { readyTimer = null; if (!streamId) setPush(false); }, 5_000);
  }
  return () => {
    topicWatches.delete(watch);
    queueSync();
    off();
  };
}
