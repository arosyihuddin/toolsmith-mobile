/**
 * CodeMirror bundle that runs inside the editor WebView. Same extensions,
 * highlight colours and languages as toolsmith-console/src/features/workspace/CodeEditor.svelte.
 * Built by scripts/sync-shared.ts into src/editor/codemirror-assets.ts.
 *
 * One EditorView; one EditorState per open file so each tab keeps its own
 * undo history. Bridge (JSON via postMessage):
 *   app -> web: open {path, content, saved}, saved {path, saved}, close {path},
 *               flush {id}, undo, redo, fontSize {size}
 *   web -> app: ready, dirty {path, dirty}, content {id, path, content}
 */
import { EditorState } from "@codemirror/state";
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection, rectangularSelection, crosshairCursor } from "@codemirror/view";
import { defaultHighlightStyle, syntaxHighlighting, indentOnInput, bracketMatching, foldGutter, foldKeymap, HighlightStyle } from "@codemirror/language";
import { defaultKeymap, history, historyKeymap, indentWithTab, undo, redo } from "@codemirror/commands";
import { javascript } from "@codemirror/lang-javascript";
import { json } from "@codemirror/lang-json";
import { html } from "@codemirror/lang-html";
import { css } from "@codemirror/lang-css";
import { python } from "@codemirror/lang-python";
import { markdown } from "@codemirror/lang-markdown";
import { yaml } from "@codemirror/lang-yaml";
import { xml } from "@codemirror/lang-xml";
import { tags } from "@lezer/highlight";

declare global {
  interface Window { ReactNativeWebView: { postMessage(data: string): void } }
}

const post = (m: unknown) => window.ReactNativeWebView.postMessage(JSON.stringify(m));

const codeHighlight = HighlightStyle.define([
  { tag: [tags.keyword, tags.controlKeyword, tags.definitionKeyword, tags.moduleKeyword], color: "#c678dd" },
  { tag: [tags.string, tags.special(tags.string)], color: "#98c379" },
  { tag: [tags.number, tags.integer, tags.float, tags.bool, tags.null], color: "#d19a66" },
  { tag: [tags.comment, tags.lineComment, tags.blockComment], color: "var(--cm-comment)", fontStyle: "italic" },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: "#61afef" },
  { tag: [tags.definition(tags.variableName), tags.definition(tags.propertyName)], color: "#e5c07b" },
  { tag: [tags.typeName, tags.className, tags.namespace], color: "#e5c07b" },
  { tag: [tags.operator, tags.punctuation, tags.separator], color: "var(--cm-fg)" },
  { tag: [tags.propertyName, tags.attributeName], color: "#e06c75" },
  { tag: [tags.tagName, tags.heading], color: "#e06c75" },
  { tag: [tags.attributeValue, tags.regexp], color: "#98c379" },
  { tag: [tags.meta, tags.annotation], color: "#56b6c2" },
]);

const appTheme = EditorView.theme({
  "&": { height: "100%", color: "rgb(var(--c-fg))", backgroundColor: "rgb(var(--c-surface-raised))", fontSize: "var(--cm-font-size, 13px)" },
  ".cm-scroller": { overflow: "auto", fontFamily: "'JetBrains Mono', 'Fira Code', ui-monospace, SFMono-Regular, Menlo, monospace", lineHeight: "1.7" },
  ".cm-content": { padding: "12px 0", caretColor: "rgb(var(--c-accent))" },
  ".cm-line": { padding: "0 12px" },
  ".cm-gutters": { backgroundColor: "rgb(var(--c-surface))", color: "rgb(var(--c-fg-faint))", border: "none", borderRight: "1px solid rgb(var(--c-line))" },
  ".cm-lineNumbers .cm-gutterElement": { padding: "0 8px 0 6px", minWidth: "36px" },
  ".cm-activeLine": { backgroundColor: "rgb(var(--c-accent) / 0.055)" },
  ".cm-activeLineGutter": { backgroundColor: "rgb(var(--c-accent) / 0.09)", color: "rgb(var(--c-fg-muted))" },
  "&.cm-focused": { outline: "none" },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground": { backgroundColor: "rgb(var(--c-accent) / 0.22)" },
  ".cm-cursor": { borderLeftColor: "rgb(var(--c-accent))" },
  ".cm-foldGutter": { width: "12px" },
}, { dark: false });

const commentTheme = EditorView.theme({ "&": { "--cm-comment": "rgb(var(--c-fg-subtle))", "--cm-fg": "rgb(var(--c-fg))" } });

function languageForFile(name: string) {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (["js", "jsx", "mjs", "cjs"].includes(ext)) return javascript();
  if (["ts", "tsx", "mts", "cts"].includes(ext)) return javascript({ typescript: true, jsx: ext.endsWith("x") });
  if (["json", "jsonc"].includes(ext)) return json();
  if (["html", "svelte", "vue"].includes(ext)) return html();
  if (["css", "scss", "less"].includes(ext)) return css();
  if (["py", "pyi"].includes(ext)) return python();
  if (["md", "mdx"].includes(ext)) return markdown();
  if (["yaml", "yml"].includes(ext)) return yaml();
  if (["xml", "svg"].includes(ext)) return xml();
  return [];
}

const states = new Map<string, EditorState>();
const saved = new Map<string, string>();
const dirty = new Map<string, boolean>();
let active = "";

function reportDirty(path: string, doc: string) {
  const next = doc !== (saved.get(path) ?? "");
  if (dirty.get(path) !== next) { dirty.set(path, next); post({ type: "dirty", path, dirty: next }); }
}

function makeState(path: string, content: string) {
  return EditorState.create({
    doc: content,
    extensions: [
      lineNumbers(), highlightActiveLineGutter(), highlightActiveLine(), drawSelection(), rectangularSelection(), crosshairCursor(),
      history(), foldGutter(), indentOnInput(), bracketMatching(),
      syntaxHighlighting(defaultHighlightStyle, { fallback: true }), syntaxHighlighting(codeHighlight),
      languageForFile(path.split("/").pop() ?? path),
      appTheme, commentTheme,
      EditorView.lineWrapping,
      keymap.of([...defaultKeymap, ...historyKeymap, ...foldKeymap, indentWithTab]),
    ],
  });
}

const view = new EditorView({
  parent: document.getElementById("editor")!,
  state: EditorState.create({ doc: "" }),
  dispatch(tr) {
    view.update([tr]);
    if (tr.docChanged && active) reportDirty(active, view.state.doc.toString());
  },
});

function show(path: string) {
  if (active) states.set(active, view.state);
  active = path;
  const state = states.get(path);
  if (state) view.setState(state);
}

function onMessage(event: MessageEvent) {
  let m: { type: string; path?: string; content?: string; saved?: string; id?: string; size?: number };
  try { m = JSON.parse(String(event.data)); } catch { return; }
  if (m.type === "open" && m.path) {
    if (!states.has(m.path) || m.content !== undefined) {
      if (!states.has(m.path)) states.set(m.path, makeState(m.path, m.content ?? ""));
      saved.set(m.path, m.saved ?? m.content ?? "");
    }
    show(m.path);
    reportDirty(m.path, view.state.doc.toString());
  } else if (m.type === "saved" && m.path) {
    saved.set(m.path, m.saved ?? "");
    const doc = m.path === active ? view.state.doc.toString() : states.get(m.path)?.doc.toString() ?? "";
    reportDirty(m.path, doc);
  } else if (m.type === "close" && m.path) {
    states.delete(m.path); saved.delete(m.path); dirty.delete(m.path);
    if (active === m.path) { active = ""; view.setState(EditorState.create({ doc: "" })); }
  } else if (m.type === "flush") {
    const path = m.path ?? active;
    const content = path === active ? view.state.doc.toString() : states.get(path)?.doc.toString() ?? "";
    post({ type: "content", id: m.id, path, content });
  } else if (m.type === "undo") undo(view);
  else if (m.type === "redo") redo(view);
  else if (m.type === "fontSize" && m.size) document.documentElement.style.setProperty("--cm-font-size", m.size + "px");
}

window.addEventListener("message", onMessage);
document.addEventListener("message", onMessage as unknown as EventListener);
post({ type: "ready" });
