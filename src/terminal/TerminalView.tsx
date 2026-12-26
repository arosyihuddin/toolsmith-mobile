/**
 * xterm.js in a WebView, fed by a native WebSocket. The runtime only accepts
 * the token as an `Authorization` header, which browser WebSockets cannot
 * send, so the socket lives on the React Native side and data is bridged.
 * Protocol matches toolsmith-console/src/features/terminal/terminal.svelte.ts.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, Text as RNText, TextInput, View } from "react-native";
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

type Status = "connecting" | "connected" | "closed" | "exited";

const safeScript = (js: string) => js.replace(/<\/script/gi, "<\\/script");

function buildHtml(theme: Record<string, string>) {
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style>${XTERM_CSS}
html,body{margin:0;padding:0;height:100%;background:${theme.background};overflow:hidden}
#t{position:absolute;inset:4px}
</style></head><body><div id="t"></div>
<script>${safeScript(XTERM_JS)}</script>
<script>${safeScript(FIT_JS)}</script>
<script>
(function(){
  var post=function(m){window.ReactNativeWebView.postMessage(JSON.stringify(m))};
  var term=new Terminal({fontFamily:'monospace',fontSize:13,cursorBlink:true,scrollback:5000,disableStdin:true,theme:${JSON.stringify(theme)},allowProposedApi:false});
  var fit=new FitAddon.FitAddon();term.loadAddon(fit);term.open(document.getElementById('t'));
  var ctrl=false;
  term.onData(function(d){
    if(ctrl&&d.length===1){var c=d.toUpperCase().charCodeAt(0);if(c>=64&&c<=95)d=String.fromCharCode(c-64);ctrl=false;post({type:'ctrl',on:false});}
    post({type:'input',data:d});
  });
  term.onResize(function(s){post({type:'resize',cols:s.cols,rows:s.rows})});
  var refit=function(){try{fit.fit()}catch(e){}};
  window.addEventListener('resize',refit);
  var onMsg=function(e){var m;try{m=JSON.parse(e.data)}catch(_){return}
    if(m.type==='write')term.write(m.data);
    else if(m.type==='restore'){term.reset();term.write(m.data||'')}
    else if(m.type==='ctrl')ctrl=!!m.on;
    else if(m.type==='focus')term.focus();
    else if(m.type==='fit')refit();
    else if(m.type==='fontSize'){term.options.fontSize=m.size;refit()}
  };
  window.addEventListener('message',onMsg);document.addEventListener('message',onMsg);
  setTimeout(function(){refit();post({type:'ready',cols:term.cols,rows:term.rows})},50);
  document.addEventListener('touchend',function(){post({type:'tap'})});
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
  const html = useMemo(() => buildHtml(xtermThemes[t.dark ? "dark" : "light"]), [t.dark]);

  const toWeb = (m: unknown) => web.current?.postMessage(JSON.stringify(m));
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
      setStatus("connected");
      if (size.current) ws.send(JSON.stringify({ type: "resize", ...size.current }));
    };
    ws.onmessage = (event) => {
      let payload: { type: string; data?: string; output?: string; message?: string; exitCode?: number };
      try { payload = JSON.parse(String(event.data)); } catch { return; }
      if (payload.type === "snapshot") toWeb({ type: "restore", data: payload.output ?? "" });
      else if (payload.type === "output" && payload.data) toWeb({ type: "write", data: payload.data });
      else if (payload.type === "exit") { setStatus("exited"); onExit?.(); }
      else if (payload.type === "error") setError(payload.message ?? payload.data ?? "Terminal error");
    };
    ws.onerror = () => { if (socket.current === ws) setError("Koneksi terminal gagal. Pastikan Tailscale aktif."); };
    ws.onclose = () => { if (socket.current === ws) setStatus((s) => (s === "exited" ? s : "closed")); };
  }, [id]);

  useEffect(() => {
    const ping = setInterval(() => send({ type: "ping", time: Date.now() }), 25000);
    return () => { clearInterval(ping); const ws = socket.current; socket.current = null; ws?.close(); };
  }, []);

  const onMessage = (e: WebViewMessageEvent) => {
    let m: { type: string; data?: string; cols?: number; rows?: number; on?: boolean };
    try { m = JSON.parse(e.nativeEvent.data); } catch { return; }
    if (m.type === "ready") { size.current = { cols: m.cols!, rows: m.rows! }; connect(); }
    else if (m.type === "input") send({ type: "input", data: m.data });
    else if (m.type === "resize") { size.current = { cols: m.cols!, rows: m.rows! }; send({ type: "resize", cols: m.cols, rows: m.rows }); }
    else if (m.type === "tap") input.current?.focus();
  };

  /** Sends typed text; with sticky Ctrl a single letter becomes its control code. */
  const typed = (text: string) => {
    if (!text) return;
    let data = text;
    if (ctrl && text.length === 1) {
      const code = text.toUpperCase().charCodeAt(0);
      if (code >= 64 && code <= 95) data = String.fromCharCode(code - 64);
      setCtrl(false);
    }
    send({ type: "input", data });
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
        source={{ html }}
        onMessage={onMessage}
        javaScriptEnabled
        keyboardDisplayRequiresUserAction={false}
        hideKeyboardAccessoryView
        style={{ flex: 1, backgroundColor: "transparent" }}
        onLayout={() => toWeb({ type: "fit" })}
      />
      <TextInput
        ref={input}
        value=""
        onChangeText={typed}
        onKeyPress={(e) => { if (e.nativeEvent.key === "Backspace") send({ type: "input", data: "\x7f" }); }}
        onSubmitEditing={() => send({ type: "input", data: "\r" })}
        submitBehavior="submit"
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        autoComplete="off"
        keyboardType={Platform.OS === "android" ? "visible-password" : "ascii-capable"}
        placeholder={ctrl ? "Ctrl + …" : "Ketuk di sini untuk mengetik"}
        placeholderTextColor={t.fgFaint}
        style={{ height: 40, paddingHorizontal: space(3), color: t.fg, backgroundColor: t.surface, borderTopColor: t.line, borderTopWidth: 1, fontFamily: "monospace", fontSize: font.sm }}
      />
      <ScrollView horizontal keyboardShouldPersistTaps="always" style={{ flexGrow: 0, backgroundColor: t.canvas, borderTopColor: t.line, borderTopWidth: 1 }} contentContainerStyle={{ padding: space(1.5), gap: space(1.5) }}>
        {KEYS.map((k) => (
          <Pressable key={k.label} onPress={() => pressKey(k)} style={{ minWidth: 40, height: 36, paddingHorizontal: space(2), borderRadius: radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: k.ctrl && ctrl ? t.accent : t.surfaceHover }}>
            <RNText style={{ color: k.ctrl && ctrl ? t.accentFg : t.fg, fontSize: font.sm, fontWeight: "600" }}>{k.label}</RNText>
          </Pressable>
        ))}
        <Pressable onPress={() => zoom(-1)} style={{ width: 40, height: 36, borderRadius: radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: t.surfaceHover }}><RNText style={{ color: t.fg, fontSize: font.sm }}>A−</RNText></Pressable>
        <Pressable onPress={() => zoom(1)} style={{ width: 40, height: 36, borderRadius: radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: t.surfaceHover }}><RNText style={{ color: t.fg, fontSize: font.sm }}>A+</RNText></Pressable>
      </ScrollView>
    </View>
  );
}
