/**
 * Full-screen TailRemote viewer inside the app. TailRemote serves its own
 * viewer on the tailnet (e.g. https://era.<tailnet>.ts.net:7443), so the
 * WebView loads it directly; links to other origins open in the browser.
 */
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { RotateCw, X } from "lucide-react-native";
import type { ComponentType, Ref } from "react";
import { useRef, useState } from "react";
import { ActivityIndicator, Linking, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView, type WebViewProps } from "react-native-webview";
import { useResource } from "../src/hooks/useResource";
import { remoteDesktopApi } from "../src/shared/api";
import { space } from "../src/theme";
import { Button, Notice, Text } from "../src/ui";

// react-native-webview's class typings resolve props to `never` under React 19 types.
const ViewerWebView = WebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebView> }>;

/** Host (with port) of an http(s) URL, lower-cased; "" for anything else. */
const hostOf = (url: string) => /^https?:\/\/([^/?#]+)/i.exec(url)?.[1]?.toLowerCase() ?? "";

export default function RemoteViewerScreen() {
  // The viewer URL comes from the runtime, not from route params, so it is always the real TailRemote origin.
  const status = useResource(() => remoteDesktopApi.status(), []);
  const url = status.data?.url ?? "";
  const insets = useSafeAreaInsets();
  const web = useRef<WebView>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const host = hostOf(url);

  return (
    <View style={{ flex: 1, backgroundColor: "#09090b" }}>
      <StatusBar hidden />
      {status.error ? (
        <View style={{ flex: 1, justifyContent: "center", padding: space(6), gap: space(3) }}>
          <Notice text={status.error} />
          <Button title="Tutup" onPress={() => router.back()} />
        </View>
      ) : !url ? null : error ? (
        <View style={{ flex: 1, justifyContent: "center", padding: space(6), gap: space(3) }}>
          <Notice text={error} />
          <Button title="Coba lagi" variant="primary" onPress={() => { setError(null); setLoading(true); web.current?.reload(); }} />
          <Button title="Tutup" onPress={() => router.back()} />
        </View>
      ) : (
        <ViewerWebView
          ref={web}
          source={{ uri: url }}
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
          onError={(e) => setError(`Viewer tidak bisa dibuka (${e.nativeEvent.description}). Pastikan Tailscale di HP aktif dan TailRemote berjalan.`)}
          onHttpError={(e) => { if (e.nativeEvent.statusCode >= 500) setError(`TailRemote membalas HTTP ${e.nativeEvent.statusCode}.`); }}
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
        <Pressable onPress={() => web.current?.reload()} hitSlop={8} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(0,0,0,0.45)", alignItems: "center", justifyContent: "center" }}>
          <RotateCw size={18} color="#fff" />
        </Pressable>
        <Pressable onPress={() => router.back()} hitSlop={8} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(0,0,0,0.45)", alignItems: "center", justifyContent: "center" }}>
          <X size={20} color="#fff" />
        </Pressable>
      </View>
    </View>
  );
}
