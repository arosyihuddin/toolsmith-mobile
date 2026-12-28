/**
 * Live server logs over Server-Sent Events. React Native has no EventSource,
 * and the runtime needs the Bearer token, so this reads the stream with an
 * XMLHttpRequest and parses events from its growing responseText.
 */
import { authHeaders } from "../shared/connection";
import type { LogLine } from "../shared/server";
import { serverApi } from "../shared/server";

export interface StreamHandlers {
  onReady: () => void;
  onLines: (lines: LogLine[], dropped: number) => void;
  onSourceError: (id: string, error: string) => void;
  /**
   * The stream ended or failed; `status` is the HTTP status when there is one
   * (429 = too many streams). -1 means it was recycled to free memory: reopen it.
   */
  onClose: (status: number, message?: string) => void;
}

export function openLogStream(ids: string[], handlers: StreamHandlers): () => void {
  const xhr = new XMLHttpRequest();
  let offset = 0;
  let buffer = "";
  let closed = false;

  const dispatch = (block: string) => {
    let event = "message";
    const data: string[] = [];
    for (const line of block.split("\n")) {
      if (line.startsWith("event:")) event = line.slice(6).trim();
      else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
    }
    if (!data.length && event === "message") return;
    try {
      const payload = data.length ? JSON.parse(data.join("\n")) : {};
      if (event === "ready") handlers.onReady();
      else if (event === "lines") handlers.onLines((payload.lines ?? []) as LogLine[], Number(payload.dropped) || 0);
      else if (event === "source-error") handlers.onSourceError(String(payload.id), String(payload.error));
    } catch { /* ignore a malformed event */ }
  };

  /** responseText keeps every byte received; past this, start a fresh request. */
  const RECYCLE_AT = 2_000_000;

  const consume = () => {
    const text = xhr.responseText ?? "";
    if (text.length <= offset) return;
    buffer += text.slice(offset);
    offset = text.length;
    let end: number;
    while ((end = buffer.indexOf("\n\n")) >= 0) {
      const block = buffer.slice(0, end).replace(/\r/g, "");
      buffer = buffer.slice(end + 2);
      dispatch(block);
    }
    if (offset > RECYCLE_AT && !closed) { closed = true; xhr.abort(); handlers.onClose(-1); }
  };

  xhr.open("GET", serverApi.streamUrl(ids));
  for (const [k, v] of Object.entries(authHeaders())) xhr.setRequestHeader(k, v);
  xhr.setRequestHeader("accept", "text/event-stream");
  // An onprogress handler makes React Native deliver the body as it arrives.
  xhr.onprogress = consume;
  xhr.onreadystatechange = () => {
    if (xhr.readyState === 3) consume();
    if (xhr.readyState === 4 && !closed) {
      consume();
      closed = true;
      let message: string | undefined;
      if (xhr.status >= 400) { try { message = (JSON.parse(xhr.responseText) as { error?: string }).error; } catch { /* plain text */ } }
      handlers.onClose(xhr.status, message);
    }
  };
  xhr.onerror = () => { if (!closed) { closed = true; handlers.onClose(0); } };
  xhr.send();

  return () => { closed = true; xhr.abort(); };
}
