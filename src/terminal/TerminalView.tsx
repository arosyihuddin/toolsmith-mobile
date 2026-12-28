/**
 * xterm.js in a WebView, fed by a native WebSocket. The runtime only accepts
 * the token as an `Authorization` header, which browser WebSockets cannot
 * send, so the socket lives on the React Native side and data is bridged.
 * Protocol matches toolsmith-console/src/features/terminal/terminal.svelte.ts.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { RNText } from "../i18n/text";
import { WebView, type WebViewMessageEvent, type WebViewProps } from "react-native-webview";
import type { ComponentRef, ComponentType, Ref } from "react";
import { terminalsApi } from "../shared/api";
import { authHeaders } from "../shared/connection";
import { xtermThemes } from "../shared/terminal-themes";
import { font, radius, space, useTheme } from "../theme";
import { Button, Notice, Row, Text } from "../ui";
import { FIT_JS, XTERM_CSS, XTERM_JS } from "./xterm-assets";

// react-native-webview's class typings resolve props to `never` under React 19 types.
const TerminalWebView = WebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebView> }>;

// The native input always holds these invisible characters so Backspace on an
// "empty" field still changes the text (Android does not report it otherwise).
const SENTINEL = "\u200B\u200B";

type Status = "connecting" | "connected" | "closed" | "exited";

// Bundled Nerd Font v3 (MesloLGS Nerd Font Mono, Apache-2.0; includes the nf-md icons
// that lsd/eza/starship use). Android reads it from
// the APK assets (expo-font plugin copies it to assets/fonts); iOS registers it with the app.
const FONT_URL = Platform.OS === "android" ? "file:///android_asset/fonts/MesloLGSNerdFontMono-Regular.ttf" : "MesloLGSNerdFontMono-Regular.ttf";
const FONT_FACE = `@font-face{font-family:"Toolsmith Nerd Font";src:local("MesloLGS Nerd Font Mono"),url("${FONT_URL}") format("truetype");font-weight:400;font-style:normal}`;
const TERMINAL_FONT = '"Toolsmith Nerd Font", "MesloLGS Nerd Font Mono", "Symbols Nerd Font Mono", monospace';
const BASE_URL = Platform.OS === "android" ? "file:///android_asset/" : "https://terminal.toolsmith.local/";

const safeScript = (js: string) => js.replace(/<\/script/gi, "<\\/script");

function buildHtml(theme: Record<string, string>) {
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style>${XTERM_CSS}
${FONT_FACE}
html,body{margin:0;padding:0;height:100%;background:${theme.background};overflow:hidden}
#t{position:absolute;inset:4px}
</style></head><body><div id="t"></div>
<script>${safeScript(XTERM_JS)}</script>
<script>${safeScript(FIT_JS)}</script>
<script>
function __tsmStart(){
  var post=function(m){window.ReactNativeWebView.postMessage(JSON.stringify(m))};
  var term=new Terminal({fontFamily:${JSON.stringify(TERMINAL_FONT)},fontSize:13,lineHeight:1.15,cursorBlink:true,cursorStyle:'block',cursorInactiveStyle:'block',scrollback:5000,theme:${JSON.stringify(theme)},allowProposedApi:false});
  var fit=new FitAddon.FitAddon();term.loadAddon(fit);term.open(document.getElementById('t'));
  // stdin stays enabled so xterm can answer the shell's terminal queries
  // (DA1/DA2, cursor position, colours; fish waits 10 s for DA1 otherwise).
  // Typing still goes through the native input, so the xterm textarea never takes the keyboard.
  if(term.textarea){term.textarea.readOnly=true;term.textarea.setAttribute('inputmode','none');term.textarea.setAttribute('tabindex','-1');}
  var ctrl=false;
  // Replies xterm makes while replaying old output must not reach the shell.
  var replay=false;
  term.onData(function(d){
    if(replay)return;
    if(ctrl&&d.length===1){var c=d.toUpperCase().charCodeAt(0);if(c>=64&&c<=95)d=String.fromCharCode(c-64);ctrl=false;post({type:'ctrl',on:false});}
    post({type:'input',data:d});
  });
  term.onResize(function(s){post({type:'resize',cols:s.cols,rows:s.rows})});
  var refit=function(){try{fit.fit()}catch(e){}};
  window.addEventListener('resize',refit);
  var onMsg=function(e){var m;try{m=JSON.parse(e.data)}catch(_){return}
    if(m.type==='write')term.write(m.data);
    else if(m.type==='restore'){replay=!m.answer;term.reset();term.write(m.data||'',function(){replay=false})}
    else if(m.type==='ctrl')ctrl=!!m.on;
    else if(m.type==='focus')term.focus();
    else if(m.type==='fit')refit();
    else if(m.type==='fontSize'){term.options.fontSize=m.size;refit()}
  };
  window.addEventListener('message',onMsg);document.addEventListener('message',onMsg);
  setTimeout(function(){refit();post({type:'ready',cols:term.cols,rows:term.rows})},50);
  document.addEventListener('touchend',function(){post({type:'tap'})});
}
// Measure cells only after the Nerd Font is loaded, or glyph widths come out wrong.
(function(){
  var started=false;var go=function(){if(!started){started=true;__tsmStart();}};
  try{document.fonts.load('13px "Toolsmith Nerd Font"').then(go,go);}catch(e){go();}
  setTimeout(go,1500);
})();
</script></body></html>`;
}

const KEYS: { label: string; seq?: string; ctrl?: true }[] = [
  { label: "Esc", seq: "\x1b" },
  { label: "Tab", seq: "\t" },
  { label: "Ctrl", ctrl: true },
  { label: "^C", seq: "\x03" },
  { label: "↑", seq: "\x1b[A" },
  { label: "↓", seq: "\x1b[B" },
  { label: "←", seq: "\x1b[D" },
  { label: "→", seq: "\x1b[C" },
  { label: "Home", seq: "\x1b[H" },
  { label: "End", seq: "\x1b[F" },
  { label: "|", seq: "|" },
  { label: "~", seq: "~" },
  { label: "/", seq: "/" },
  { label: "-", seq: "-" },
];

/**
 * Sessions this app just created. Their first snapshot still holds the shell's
 * start-up queries (fish waits 10 s for the DA1 reply), so those get answered;
 * replays of older sessions do not.
 */
export const freshTerminals = new Set<string>();

export function TerminalView({ id, onExit }: { id: string; onExit?: () => void }) {
  const t = useTheme();
  const web = useRef<WebView>(null);
  const socket = useRef<WebSocket | null>(null);
  const size = useRef<{ cols: number; rows: number } | null>(null);
  const [status, setStatus] = useState<Status>("connecting");
  const [error, setError] = useState<string | null>(null);
  const [ctrl, setCtrl] = useState(false);
  const [fontSize, setFontSize] = useState(13);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const webReady = useRef(false);
  const queued = useRef<unknown[]>([]);
  /** Messages for xterm wait until the WebView has loaded it. */
  const html = useMemo(() => buildHtml(xtermThemes[t.dark ? "dark" : "light"]), [t.dark]);
  // A new page (theme change) must load xterm again before it can receive output.
  useEffect(() => { webReady.current = false; }, [html]);

  const toWeb = (m: unknown) => {
    if (!webReady.current) { queued.current.push(m); return; }
    web.current?.postMessage(JSON.stringify(m));
  };
  const send = (m: unknown) => { if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(m)); };

  const connect = useCallback(() => {
    socket.current?.close();
    setStatus("connecting");
    setError(null);
    // React Native's WebSocket accepts headers as a third argument.
    const WS = WebSocket as unknown as new (url: string, protocols: string[] | undefined, options: { headers: Record<string, string> }) => WebSocket;
    const ws = new WS(terminalsApi.socketUrl(id), undefined, { headers: authHeaders() });
    socket.current = ws;
    ws.onopen = () => {
      if (socket.current !== ws) return;
      setStatus((s) => (s === "exited" ? s : "connected"));
      if (size.current) ws.send(JSON.stringify({ type: "resize", ...size.current }));
    };
    ws.onmessage = (event) => {
      let payload: { type: string; data?: string; output?: string; message?: string; exitCode?: number; terminal?: { status?: string } };
      try { payload = JSON.parse(String(event.data)); } catch { return; }
      if (payload.type === "snapshot" && payload.terminal?.status === "exited") setStatus("exited");
      if (payload.type === "snapshot") { queued.current = queued.current.filter((q) => (q as { type: string }).type !== "write" && (q as { type: string }).type !== "restore"); toWeb({ type: "restore", data: payload.output ?? "", answer: freshTerminals.delete(id) }); }
      else if (payload.type === "output" && payload.data) toWeb({ type: "write", data: payload.data });
      else if (payload.type === "exit") { setStatus("exited"); onExit?.(); }
      else if (payload.type === "error") setError(payload.message ?? payload.data ?? "Terminal error");
    };
    ws.onerror = () => { if (socket.current === ws) setError("Koneksi terminal gagal. Pastikan server bisa dijangkau dari HP ini."); };
    ws.onclose = () => { if (socket.current === ws) setStatus((s) => (s === "exited" ? s : "closed")); };
  }, [id]);

  // Open the socket right away, in parallel with loading xterm in the WebView.
  useEffect(() => { connect(); }, [connect]);

  useEffect(() => {
    const ping = setInterval(() => send({ type: "ping", time: Date.now() }), 25000);
    return () => { clearInterval(ping); const ws = socket.current; socket.current = null; ws?.close(); };
  }, []);

  const onMessage = (e: WebViewMessageEvent) => {
    let m: { type: string; data?: string; cols?: number; rows?: number; on?: boolean };
    try { m = JSON.parse(e.nativeEvent.data); } catch { return; }
    if (m.type === "ready") {
      size.current = { cols: m.cols!, rows: m.rows! };
      webReady.current = true;
      const pendingMsgs = queued.current;
      queued.current = [];
      for (const q of pendingMsgs) web.current?.postMessage(JSON.stringify(q));
      send({ type: "resize", ...size.current });
    }
    else if (m.type === "input") send({ type: "input", data: m.data });
    else if (m.type === "resize") { size.current = { cols: m.cols!, rows: m.rows! }; send({ type: "resize", cols: m.cols, rows: m.rows }); }
    else if (m.type === "tap") {
      // Re-open the keyboard even when the field kept focus after it was dismissed.
      const field = input.current;
      if (field?.isFocused()) { field.blur(); setTimeout(() => field.focus(), 50); } else field?.focus();
    }
  };

  // The field is only a capture surface: we send the *difference* to the
  // previous text (new characters, or DEL per removed character) so fast
  // typing, keyboard suggestions and Backspace each reach the shell once.
  const prevText = useRef(SENTINEL);
  const [field, setField] = useState({ text: SENTINEL });
  // Some keyboards deliver Enter only as a key event, not as "\n" in the text.
  const enterSent = useRef(0);
  const textEnter = useRef(0);
  const keyPress = (e: { nativeEvent: { key: string } }) => {
    if (e.nativeEvent.key !== "Enter") return;
    if (Date.now() - textEnter.current < 400) { textEnter.current = 0; return; }
    enterSent.current = Date.now();
    send({ type: "input", data: "\r" });
  };
  const typed = (text: string) => {
    const prev = prevText.current;
    let p = 0;
    while (p < prev.length && p < text.length && prev[p] === text[p]) p++;
    const removed = prev.length - p;
    let inserted = text.slice(p).replace(/\u200B/g, "").replace(/\r?\n/g, "\r");
    if (ctrl && removed === 0 && inserted.length === 1) {
      const code = inserted.toUpperCase().charCodeAt(0);
      if (code >= 64 && code <= 95) inserted = String.fromCharCode(code - 64);
      setCtrl(false);
    }
    // Drop the newline that follows an Enter already sent from onKeyPress.
    if (enterSent.current && Date.now() - enterSent.current < 400 && inserted.includes("\r")) { inserted = inserted.replace("\r", ""); enterSent.current = 0; }
    else if (inserted.includes("\r")) textEnter.current = Date.now();
    const data = "\x7f".repeat(removed) + inserted;
    if (data) send({ type: "input", data });
    // Start over after Enter, when the field gets long, or once the sentinel is consumed.
    if (/\n/.test(text) || text.length > 64 || !text.startsWith(SENTINEL)) {
      prevText.current = SENTINEL;
      setField({ text: SENTINEL });
    } else {
      prevText.current = text;
      setField({ text });
    }
  };

  const pressKey = (k: (typeof KEYS)[number]) => {
    if (k.ctrl) { setCtrl((c) => !c); input.current?.focus(); return; }
    send({ type: "input", data: k.seq });
    input.current?.focus();
  };
  const zoom = (delta: number) => { const next = Math.max(9, Math.min(22, fontSize + delta)); setFontSize(next); toWeb({ type: "fontSize", size: next }); };

  return (
    <View style={{ flex: 1, backgroundColor: xtermThemes[t.dark ? "dark" : "light"].background }}>
      {status !== "connected" || error ? (
        <View style={{ padding: space(2), gap: space(2), backgroundColor: t.surface }}>
          {error ? <Notice text={error} /> : null}
          <Row style={{ justifyContent: "space-between" }}>
            <Text size="sm" tone="subtle">{status === "connecting" ? "Menghubungkan…" : status === "exited" ? "Sesi sudah selesai." : status === "closed" ? "Terputus." : "Terhubung"}</Text>
            {status === "closed" ? <Button title="Sambung ulang" onPress={connect} /> : null}
          </Row>
        </View>
      ) : null}
      <TerminalWebView
        ref={web}
        originWhitelist={["*"]}
        source={{ html, baseUrl: BASE_URL }}
        allowFileAccess
        allowFileAccessFromFileURLs
        onMessage={onMessage}
        javaScriptEnabled
        keyboardDisplayRequiresUserAction={false}
        hideKeyboardAccessoryView
        style={{ flex: 1, backgroundColor: "transparent" }}
        onLayout={() => toWeb({ type: "fit" })}
      />
      <TextInput
        ref={input}
        value={field.text}
        selection={{ start: field.text.length, end: field.text.length }}
        onChangeText={typed}
        onKeyPress={keyPress}
        multiline
        scrollEnabled={false}
        submitBehavior="newline"
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        autoComplete="off"
        keyboardType={Platform.OS === "android" ? "visible-password" : "ascii-capable"}
        accessibilityLabel="Input terminal"
        caretHidden
        // Invisible capture field: the terminal itself is the typing surface.
        style={{ position: "absolute", left: 0, bottom: 0, width: 240, height: 44, opacity: 0, color: "transparent", zIndex: -1 }}
        pointerEvents="none"
      />
      <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, backgroundColor: t.dark ? "#141414" : "#ECECEC", borderTopColor: t.dark ? "#2A2A2A" : "#D6D6D6", borderTopWidth: StyleSheet.hairlineWidth }} contentContainerStyle={{ paddingHorizontal: 4, paddingVertical: 3, gap: 2 }}>
        {KEYS.map((k) => (
          <Pressable key={k.label} onPress={() => pressKey(k)} style={({ pressed }) => ({ minWidth: 46, height: 34, paddingHorizontal: space(2), borderRadius: 4, alignItems: "center", justifyContent: "center", backgroundColor: k.ctrl && ctrl ? t.accent : pressed ? (t.dark ? "#333" : "#D0D0D0") : "transparent" })}>
            <RNText style={{ color: k.ctrl && ctrl ? t.accentFg : t.dark ? "#E6E6E6" : "#222", fontSize: font.sm, fontFamily: "monospace", fontWeight: "600" }}>{k.label}</RNText>
          </Pressable>
        ))}
        <Pressable onPress={() => zoom(-1)} style={{ width: 42, height: 34, alignItems: "center", justifyContent: "center" }}><RNText style={{ color: t.dark ? "#9A9A9A" : "#555", fontSize: font.sm }}>A−</RNText></Pressable>
        <Pressable onPress={() => zoom(1)} style={{ width: 42, height: 34, alignItems: "center", justifyContent: "center" }}><RNText style={{ color: t.dark ? "#9A9A9A" : "#555", fontSize: font.sm }}>A+</RNText></Pressable>
      </ScrollView>
    </View>
  );
}
