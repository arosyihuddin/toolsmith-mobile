/**
 * CodeMirror bundle that runs inside the editor WebView. Same extensions and
 * languages as toolsmith-console/src/features/workspace/CodeEditor.svelte, with
 * VS Code's Dark+ / Light+ colours (window.__tsmTheme = "dark" | "light").
 * Built by scripts/sync-shared.ts into src/editor/codemirror-assets.ts.
 *
 * One EditorView; one EditorState per open file so each tab keeps its own
 * undo history. Bridge (JSON via postMessage):
 *   app -> web: open {path, content, saved}, saved {path, saved}, close {path},
 *               flush {id}, undo, redo, fontSize {size}, vim {enabled},
 *               vimKey {keys: string[]}, focus
 *   web -> app: ready, dirty {path, dirty}, content {id, path, content},
 *               cursor {path, line, col, selected, lines},
 *               vimMode {mode}, vimCommand {cmd: write|quit|writeQuit|writeAll|quitAll}
 */
import { Compartment, EditorState } from "@codemirror/state";
import { getCM, Vim, vim } from "@replit/codemirror-vim";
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

const dark = (window as unknown as { __tsmTheme?: string }).__tsmTheme !== "light";

// VS Code Dark+ / Light+ token colours.
const P = dark
  ? { kw: "#569CD6", ctrl: "#C586C0", str: "#CE9178", num: "#B5CEA8", com: "#6A9955", fn: "#DCDCAA", type: "#4EC9B0", vari: "#9CDCFE", prop: "#9CDCFE", tag: "#569CD6", attr: "#9CDCFE", regexp: "#D16969", meta: "#C586C0", heading: "#569CD6", op: "#D4D4D4", bool: "#569CD6" }
  : { kw: "#0000FF", ctrl: "#AF00DB", str: "#A31515", num: "#098658", com: "#008000", fn: "#795E26", type: "#267F99", vari: "#001080", prop: "#001080", tag: "#800000", attr: "#E50000", regexp: "#811F3F", meta: "#AF00DB", heading: "#0000FF", op: "#000000", bool: "#0000FF" };

const codeHighlight = HighlightStyle.define([
  { tag: [tags.controlKeyword, tags.moduleKeyword], color: P.ctrl },
  { tag: [tags.keyword, tags.definitionKeyword, tags.modifier, tags.operatorKeyword], color: P.kw },
  { tag: [tags.bool, tags.null, tags.atom, tags.self], color: P.bool },
  { tag: [tags.string, tags.special(tags.string), tags.character], color: P.str },
  { tag: [tags.number, tags.integer, tags.float], color: P.num },
  { tag: [tags.comment, tags.lineComment, tags.blockComment, tags.docComment], color: P.com, fontStyle: "italic" },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName), tags.function(tags.definition(tags.variableName))], color: P.fn },
  { tag: [tags.typeName, tags.className, tags.namespace, tags.definition(tags.typeName)], color: P.type },
  { tag: [tags.variableName, tags.definition(tags.variableName)], color: P.vari },
  { tag: [tags.propertyName, tags.definition(tags.propertyName)], color: P.prop },
  { tag: [tags.operator, tags.punctuation, tags.separator, tags.bracket], color: P.op },
  { tag: [tags.tagName], color: P.tag },
  { tag: [tags.attributeName], color: P.attr },
  { tag: [tags.attributeValue], color: P.str },
  { tag: [tags.regexp], color: P.regexp },
  { tag: [tags.meta, tags.annotation, tags.processingInstruction], color: P.meta },
  { tag: [tags.heading], color: P.heading, fontWeight: "bold" },
  { tag: [tags.strong], fontWeight: "bold" },
  { tag: [tags.emphasis], fontStyle: "italic" },
  { tag: [tags.link, tags.url], color: P.str, textDecoration: "underline" },
]);

const C = dark
  ? { bg: "#1E1E1E", fg: "#D4D4D4", gutter: "#1E1E1E", lineNo: "#858585", lineNoActive: "#C6C6C6", activeLine: "#2A2D2E", selection: "#264F78", cursor: "#AEAFAD", match: "#3A3D41" }
  : { bg: "#FFFFFF", fg: "#000000", gutter: "#FFFFFF", lineNo: "#237893", lineNoActive: "#0B216F", activeLine: "#F0F4FA", selection: "#ADD6FF", cursor: "#000000", match: "#E8E8E8" };

const appTheme = EditorView.theme({
  "&": { height: "100%", color: C.fg, backgroundColor: C.bg, fontSize: "var(--cm-font-size, 13px)" },
  ".cm-scroller": { overflow: "auto", fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', ui-monospace, Menlo, monospace", lineHeight: "1.6" },
  ".cm-content": { padding: "6px 0", caretColor: C.cursor },
  ".cm-line": { padding: "0 10px 0 6px" },
  ".cm-gutters": { backgroundColor: C.gutter, color: C.lineNo, border: "none" },
  ".cm-lineNumbers .cm-gutterElement": { padding: "0 6px 0 10px", minWidth: "34px" },
  ".cm-activeLine": { backgroundColor: C.activeLine },
  ".cm-activeLineGutter": { backgroundColor: "transparent", color: C.lineNoActive },
  "&.cm-focused": { outline: "none" },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection": { backgroundColor: C.selection + " !important" },
  ".cm-cursor": { borderLeftColor: C.cursor, borderLeftWidth: "2px" },
  ".cm-matchingBracket": { backgroundColor: C.match, outline: "1px solid " + C.lineNo },
  ".cm-foldGutter": { width: "12px" },
  ".cm-foldPlaceholder": { backgroundColor: C.match, border: "none", color: C.lineNo },
}, { dark });

const commentTheme = EditorView.theme({
  ".cm-vim-panel": { padding: "2px 8px", fontFamily: "'JetBrains Mono', ui-monospace, monospace", fontSize: "13px", backgroundColor: dark ? "#252526" : "#F3F3F3", color: C.fg },
  ".cm-vim-panel input": { color: C.fg, background: "transparent", border: "none", outline: "none", fontFamily: "inherit", fontSize: "inherit" },
  ".cm-fat-cursor": { background: (dark ? "#AEAFAD" : "#000000") + " !important", color: C.bg + " !important" },
  "&:not(.cm-focused) .cm-fat-cursor": { background: "none !important", outline: "solid 1px " + C.cursor },
});

// Vim mode (Neovim-like keys). ":w", ":q", ":wq", ":x", ":wa", ":qa" go to the app.
const vimCompartment = new Compartment();
let vimEnabled = false;
const vimExtension = () => (vimEnabled ? vim({ status: true }) : []);
Vim.defineEx("write", "w", () => post({ type: "vimCommand", cmd: "write" }));
Vim.defineEx("quit", "q", () => post({ type: "vimCommand", cmd: "quit" }));
Vim.defineEx("wq", "wq", () => post({ type: "vimCommand", cmd: "writeQuit" }));
Vim.defineEx("xit", "x", () => post({ type: "vimCommand", cmd: "writeQuit" }));
Vim.defineEx("wall", "wa", () => post({ type: "vimCommand", cmd: "writeAll" }));
Vim.defineEx("qall", "qa", () => post({ type: "vimCommand", cmd: "quitAll" }));
// Soft keyboards have no Esc key: "jk" / "jj" leave insert mode, like common nvim configs.
Vim.map("jk", "<Esc>", "insert");
Vim.map("jj", "<Esc>", "insert");
Vim.map("Y", "y$", "normal");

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
      vimCompartment.of(vimExtension()),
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
    if ((tr.selection || tr.docChanged) && active) reportCursor();
  },
});

let cursorTimer: ReturnType<typeof setTimeout> | undefined;
function reportCursor() {
  clearTimeout(cursorTimer);
  cursorTimer = setTimeout(() => {
    const sel = view.state.selection.main;
    const line = view.state.doc.lineAt(sel.head);
    post({ type: "cursor", path: active, line: line.number, col: sel.head - line.from + 1, selected: Math.abs(sel.to - sel.from), lines: view.state.doc.lines });
  }, 80);
}

let lastMode = "";
function watchVim() {
  const cm = getCM(view) as (ReturnType<typeof getCM> & { __tsm?: boolean }) | null;
  if (!vimEnabled || !cm) { if (lastMode !== "off") { lastMode = "off"; post({ type: "vimMode", mode: "off" }); } return; }
  if (!cm.__tsm) {
    cm.__tsm = true;
    cm.on("vim-mode-change", (e: { mode: string; subMode?: string }) => {
      lastMode = e.mode + (e.subMode ? " " + e.subMode : "");
      post({ type: "vimMode", mode: lastMode });
    });
  }
  const st = (cm.state as { vim?: { insertMode?: boolean; visualMode?: boolean } }).vim;
  const mode = st?.insertMode ? "insert" : st?.visualMode ? "visual" : "normal";
  lastMode = mode;
  post({ type: "vimMode", mode });
}

function setVim(enabled: boolean) {
  vimEnabled = enabled;
  for (const [path, state] of states) if (path !== active) states.set(path, state.update({ effects: vimCompartment.reconfigure(vimExtension()) }).state);
  view.dispatch({ effects: vimCompartment.reconfigure(vimExtension()) });
  setTimeout(watchVim, 0);
}

function show(path: string) {
  if (active) states.set(active, view.state);
  active = path;
  const state = states.get(path);
  if (state) view.setState(state);
  reportCursor();
  setTimeout(watchVim, 0);
}

function onMessage(event: MessageEvent) {
  let m: { type: string; path?: string; content?: string; saved?: string; id?: string; size?: number; enabled?: boolean; keys?: string[] };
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
  else if (m.type === "vim") setVim(!!m.enabled);
  else if (m.type === "vimKey" && m.keys) {
    const cm = getCM(view);
    if (cm) { view.focus(); for (const k of m.keys) Vim.handleKey(cm as never, k, "user"); }
  } else if (m.type === "focus") view.focus();
  else if (m.type === "fontSize" && m.size) document.documentElement.style.setProperty("--cm-font-size", m.size + "px");
}

window.addEventListener("message", onMessage);
document.addEventListener("message", onMessage as unknown as EventListener);
post({ type: "ready" });
