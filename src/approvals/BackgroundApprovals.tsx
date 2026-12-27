/**
 * Keeps the Android approval watcher (modules/approval-watcher) in step with the
 * app: it follows the active instance and stays quiet while the app is open,
 * because the in-app approval modal already shows new requests then.
 */
import { useEffect } from "react";
import { Alert, AppState, PermissionsAndroid, Platform } from "react-native";
import { approvalWatcher } from "../../modules/approval-watcher";
import { getRuntime } from "../shared/connection";
import { useSession } from "../session/SessionProvider";
import { currentLang, useI18n } from "../i18n";

export function ApprovalWatcherSync() {
  const { instanceId, activeInstance } = useSession();
  const { lang } = useI18n();

  useEffect(() => {
    if (!approvalWatcher.available) return;
    approvalWatcher.setForeground(AppState.currentState === "active");
    const sub = AppState.addEventListener("change", (s) => approvalWatcher.setForeground(s === "active"));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    const runtime = getRuntime();
    if (!approvalWatcher.available || !runtime || !approvalWatcher.isEnabled()) return;
    approvalWatcher.start(runtime.baseUrl, runtime.credential, activeInstance?.name ?? "Toolsmith", lang);
  }, [instanceId, activeInstance?.baseUrl, lang]);

  return null;
}

/** Turns background approval notifications on (asking for the permissions it needs) or off. */
export async function setBackgroundApprovals(enabled: boolean, instanceName: string): Promise<boolean> {
  if (!approvalWatcher.available) return false;
  if (!enabled) { approvalWatcher.stop(); return false; }
  const runtime = getRuntime();
  if (!runtime) return false;
  if (Platform.OS === "android" && Number(Platform.Version) >= 33) {
    const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    if (result !== PermissionsAndroid.RESULTS.GRANTED) {
      Alert.alert("Izin notifikasi ditolak", "Aktifkan notifikasi untuk Toolsmith di Pengaturan Android agar approval bisa muncul.");
      return false;
    }
  }
  approvalWatcher.start(runtime.baseUrl, runtime.credential, instanceName, currentLang());
  if (!approvalWatcher.isIgnoringBatteryOptimizations()) {
    Alert.alert(
      "Optimasi baterai",
      "Supaya approval tetap masuk saat layar mati, izinkan Toolsmith berjalan tanpa dibatasi optimasi baterai.",
      [{ text: "Nanti", style: "cancel" }, { text: "Buka pengaturan", onPress: () => approvalWatcher.requestIgnoreBatteryOptimizations() }],
    );
  }
  return true;
}
