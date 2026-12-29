/**
 * Full-screen TailRemote viewer inside the app.
 *
 * The viewer goes through the Toolsmith runtime, like in the web console,
 * so the phone does not need Tailscale: the app asks the runtime for a
 * one-time ticket (with the API token), and the WebView opens
 * /api/remote-desktop/view/?ticket=..., which the runtime exchanges for a
 * viewer-only cookie. The API token never enters the WebView.
 *
 * Runtimes older than Toolsmith MCP 0.9.3 have no tickets; then the app
 * falls back to TailRemote's own tailnet address, which needs Tailscale.
 * Links to other origins open in the browser.
 */
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { X } from "lucide-react-native";
import type { ComponentType, Ref } from "react";
import * as SecureStore from "expo-secure-store";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Linking, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView, type WebViewProps } from "react-native-webview";
import { useResource } from "../src/hooks/useResource";
import { tr } from "../src/i18n";
import { ONE_FINGER_SCROLL_JS } from "../src/remote/one-finger-scroll";
import { LIVE_TYPING_JS } from "../src/remote/live-typing";
import { viewerControlsJs } from "../src/remote/viewer-controls";
import { remoteDesktopApi } from "../src/shared/api";
import { runtimeUrl } from "../src/shared/runtime-url";
import { space } from "../src/theme";
import { Button, Notice, Text } from "../src/ui";

// react-native-webview's class typings resolve props to `never` under React 19 types.
const ViewerWebView = WebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebView> }>;

/** Host (with port) of an http(s) URL, lower-cased; "" for anything else. */
const SCROLL_PREF = "toolsmith.remoteOneFingerScroll";
const CURSOR_PREF = "toolsmith.remoteShowCursor";

const hostOf = (url: string) => /^https?:\/\/([^/?#]+)/i.exec(url)?.[1]?.toLowerCase() ?? "";

type Viewer = { uri: string; viaRuntime: boolean };

/** Where the WebView opens the viewer: the runtime proxy with a fresh ticket, or the tailnet address on older runtimes. */
async function openViewer(): Promise<Viewer> {
  const status = await remoteDesktopApi.status();
  if (status.supported === false) {
    throw new Error(`TailRemote ${status.version || "versi tidak dikenal"} terlalu lama. Perbarui ke ${status.minVersion ?? "2.5.1"} atau lebih baru di komputer runtime.`);
  }
  if (!status.running) throw new Error("TailRemote tidak berjalan. Jalankan dari layar Remote Desktop.");
  try {
    const ticket = await remoteDesktopApi.viewTicket();
    return { uri: runtimeUrl(ticket.path), viaRuntime: true };
  } catch (error) {
    // Older runtimes answer 404 here: use TailRemote's tailnet address instead.
    if ((error as { status?: number } | null)?.status !== 404) throw error;
    if (!status.url) throw new Error("Runtime ini belum bisa meneruskan viewer, dan TailRemote tidak punya alamat tailnet.");
    return { uri: status.url, viaRuntime: false };
  }
}

export default function RemoteViewerScreen() {
  // The viewer address comes from the runtime, not from route params.
  const status = useResource(openViewer, []);
  const url = status.data?.uri ?? "";
  const viaRuntime = status.data?.viaRuntime ?? true;
  const renewed = useRef(false);
  const insets = useSafeAreaInsets();
  const web = useRef<WebView>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const host = hostOf(url);
  // One-finger drag scrolls the remote screen (default) or pans the local view (TailRemote's own behaviour).
  const [oneFingerScroll, setOneFingerScroll] = useState(true);
  // Keep the computer's own cursor visible during the session (phone as a second screen).
  const [showCursor, setShowCursor] = useState(false);
  const [prefLoaded, setPrefLoaded] = useState(false);
  useEffect(() => {
    Promise.all([
      SecureStore.getItemAsync(SCROLL_PREF).then((v) => setOneFingerScroll(v !== "0")).catch(() => undefined),
      SecureStore.getItemAsync(CURSOR_PREF).then((v) => setShowCursor(v === "1")).catch(() => undefined),
    ]).finally(() => setPrefLoaded(true));
  }, []);
  // The scroll/pan toggle and Reload live inside TailRemote's own controls (see viewer-controls).
  const onViewerMessage = (raw: string) => {
    let msg: { type?: string; on?: boolean } | null = null;
    try { msg = JSON.parse(raw); } catch { return; }
    if (msg?.type === "scrollMode") {
      const next = msg.on !== false;
      setOneFingerScroll(next);
      void SecureStore.setItemAsync(SCROLL_PREF, next ? "1" : "0").catch(() => undefined);
    } else if (msg?.type === "showCursor") {
      const next = msg.on === true;
      setShowCursor(next);
      void SecureStore.setItemAsync(CURSOR_PREF, next ? "1" : "0").catch(() => undefined);
    } else if (msg?.type === "reload") {
      setLoading(true);
      web.current?.reload();
    }
  };
  const controlsJs = viewerControlsJs({ scroll: tr("1 jari: scroll"), pan: tr("1 jari: geser"), reload: tr("Muat ulang"), cursorOn: tr("Kursor komputer: tampil"), cursorOff: tr("Kursor komputer: disembunyikan") });

  return (
    <View style={{ flex: 1, backgroundColor: "#09090b" }}>
      <StatusBar hidden />
      {status.error ? (
        <View style={{ flex: 1, justifyContent: "center", padding: space(6), gap: space(3) }}>
          <Notice text={status.error} />
          <Button title="Tutup" onPress={() => router.back()} />
        </View>
      ) : !url || !prefLoaded ? null : error ? (
        <View style={{ flex: 1, justifyContent: "center", padding: space(6), gap: space(3) }}>
          <Notice text={error} />
          <Button title="Coba lagi" variant="primary" onPress={() => { setError(null); setLoading(true); renewed.current = false; status.refresh(); }} />
          <Button title="Tutup" onPress={() => router.back()} />
        </View>
      ) : (
        <ViewerWebView
          ref={web}
          source={{ uri: url }}
          injectedJavaScriptBeforeContentLoaded={`window.__tsmOneFingerScroll = ${oneFingerScroll}; window.__tsmShowCursor = ${showCursor};` + ONE_FINGER_SCROLL_JS + LIVE_TYPING_JS + controlsJs}
          onMessage={(e) => onViewerMessage(e.nativeEvent.data)}
          style={{ flex: 1, backgroundColor: "#09090b" }}
          javaScriptEnabled
          domStorageEnabled
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          allowsFullscreenVideo
          mediaCapturePermissionGrantType="prompt"
          setSupportMultipleWindows={false}
          keyboardDisplayRequiresUserAction={false}
          hideKeyboardAccessoryView
          overScrollMode="never"
          bounces={false}
          onLoadEnd={() => setLoading(false)}
          onError={(e) => setError(viaRuntime
            ? `Viewer tidak bisa dibuka (${e.nativeEvent.description}). Pastikan HP terhubung ke internet dan server Toolsmith bisa dijangkau.`
            : `Viewer tidak bisa dibuka (${e.nativeEvent.description}). Pastikan Tailscale di HP aktif dan TailRemote berjalan.`)}
          onHttpError={(e) => {
            const code = e.nativeEvent.statusCode;
            // The viewer session ended (expired, or the runtime restarted): get a new ticket once.
            if (viaRuntime && (code === 401 || code === 403) && !renewed.current) {
              renewed.current = true;
              setLoading(true);
              status.refresh();
              return;
            }
            if (code >= 500 || code === 401 || code === 403) setError(`Viewer membalas HTTP ${code}.`);
          }}
          onShouldStartLoadWithRequest={(req) => {
            if (!/^https?:/i.test(req.url) || hostOf(req.url) === host) return true;
            void Linking.openURL(req.url);
            return false;
          }}
        />
      )}
      {(loading || !url) && !error && !status.error ? (
        <View pointerEvents="none" style={{ position: "absolute", inset: 0, alignItems: "center", justifyContent: "center", gap: space(2) }}>
          <ActivityIndicator color="#a1a1aa" />
          <Text size="sm" style={{ color: "#a1a1aa" }}>Menghubungkan ke TailRemote…</Text>
        </View>
      ) : null}
      <View style={{ position: "absolute", top: insets.top + space(2), right: insets.right + space(2), flexDirection: "row", gap: space(2) }}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(0,0,0,0.45)", alignItems: "center", justifyContent: "center" }}>
          <X size={20} color="#fff" />
        </Pressable>
      </View>
    </View>
  );
}
