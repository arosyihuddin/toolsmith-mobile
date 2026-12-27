/** CodeMirror (bundled, offline) in a WebView with an imperative bridge. */
import { forwardRef, useImperativeHandle, useMemo, useRef, type ComponentType, type Ref } from "react";
import { WebView, type WebViewMessageEvent, type WebViewProps } from "react-native-webview";
import { useTheme } from "../theme";
import { CODEMIRROR_JS } from "./codemirror-assets";

// react-native-webview's class typings resolve props to `never` under React 19 types.
const EditorWebView = WebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebView> }>;

export interface CodeEditorHandle {
  open(path: string, content?: string, saved?: string): void;
  markSaved(path: string, saved: string): void;
  close(path: string): void;
  /** Current text of a tab (the active one by default). */
  getContent(path?: string): Promise<string>;
  undo(): void;
  redo(): void;
  setFontSize(size: number): void;
  setVim(enabled: boolean): void;
  /** Feed keys to Vim, e.g. ["<Esc>"], [":"], ["<C-r>"]. */
  vimKeys(keys: string[]): void;
}

export type VimCommand = "write" | "quit" | "writeQuit" | "writeAll" | "quitAll";

// Token RGB triplets from toolsmith-console/src/lib/styles/tokens.css.
const TOKENS = {
  light: { fg: "10 10 10", "fg-muted": "64 64 64", "fg-subtle": "115 115 115", "fg-faint": "163 163 163", surface: "255 255 255", "surface-raised": "255 255 255", line: "229 229 229", accent: "94 106 210" },
  dark: { fg: "240 240 240", "fg-muted": "204 204 204", "fg-subtle": "156 156 156", "fg-faint": "117 117 117", surface: "24 24 24", "surface-raised": "30 30 30", line: "42 42 42", accent: "124 134 232" },
};

function buildHtml(dark: boolean) {
  const vars = Object.entries(TOKENS[dark ? "dark" : "light"]).map(([k, v]) => `--c-${k}:${v};`).join("");
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style>:root{${vars}color-scheme:${dark ? "dark" : "light"}}html,body{margin:0;height:100%;background:${dark ? "#1E1E1E" : "#FFFFFF"}}#editor{position:absolute;inset:0}</style>
</head><body><div id="editor"></div><script>window.__tsmTheme=${JSON.stringify(dark ? "dark" : "light")};</script><script>${CODEMIRROR_JS.replace(/<\/script/gi, "<\\/script")}</script></body></html>`;
}

export interface CursorInfo { path: string; line: number; col: number; selected: number; lines: number }

export const CodeEditorView = forwardRef<CodeEditorHandle, { onReady?: () => void; onDirty?: (path: string, dirty: boolean) => void; onCursor?: (info: CursorInfo) => void; onVimMode?: (mode: string) => void; onVimCommand?: (cmd: VimCommand) => void }>(function CodeEditorView({ onReady, onDirty, onCursor, onVimMode, onVimCommand }, ref) {
  const t = useTheme();
  const web = useRef<WebView>(null);
  const pending = useRef(new Map<string, (content: string) => void>());
  const html = useMemo(() => buildHtml(t.dark), [t.dark]);
  const send = (m: unknown) => web.current?.postMessage(JSON.stringify(m));

  useImperativeHandle(ref, () => ({
    open: (path, content, saved) => send({ type: "open", path, content, saved }),
    markSaved: (path, saved) => send({ type: "saved", path, saved }),
    close: (path) => send({ type: "close", path }),
    getContent: (path) => new Promise<string>((resolve) => {
      const id = Math.random().toString(36).slice(2);
      pending.current.set(id, resolve);
      send({ type: "flush", id, path });
    }),
    undo: () => send({ type: "undo" }),
    redo: () => send({ type: "redo" }),
    setFontSize: (size) => send({ type: "fontSize", size }),
    setVim: (enabled) => send({ type: "vim", enabled }),
    vimKeys: (keys) => send({ type: "vimKey", keys }),
  }), []);

  const onMessage = (e: WebViewMessageEvent) => {
    let m: { type: string; path?: string; dirty?: boolean; id?: string; content?: string; line?: number; col?: number; selected?: number; lines?: number; mode?: string; cmd?: string };
    try { m = JSON.parse(e.nativeEvent.data); } catch { return; }
    if (m.type === "ready") onReady?.();
    else if (m.type === "dirty" && m.path) onDirty?.(m.path, !!m.dirty);
    else if (m.type === "cursor" && m.path) onCursor?.({ path: m.path, line: m.line ?? 1, col: m.col ?? 1, selected: m.selected ?? 0, lines: m.lines ?? 0 });
    else if (m.type === "vimMode") onVimMode?.(m.mode ?? "off");
    else if (m.type === "vimCommand" && m.cmd) onVimCommand?.(m.cmd as VimCommand);
    else if (m.type === "content" && m.id) { pending.current.get(m.id)?.(m.content ?? ""); pending.current.delete(m.id); }
  };

  return (
    <EditorWebView
      ref={web}
      originWhitelist={["*"]}
      source={{ html, baseUrl: "https://editor.toolsmith.local/" }}
      onMessage={onMessage}
      javaScriptEnabled
      keyboardDisplayRequiresUserAction={false}
      hideKeyboardAccessoryView
      style={{ flex: 1, backgroundColor: t.dark ? "#1E1E1E" : "#FFFFFF" }}
    />
  );
});
