/** Android-only background approval watcher (foreground service + notifications). */
import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";

interface ApprovalWatcherNative {
  start(baseUrl: string, token: string, instanceName: string, intervalMs: number, lang: string): void;
  stop(): void;
  isEnabled(): boolean;
  setForeground(foreground: boolean): void;
  isIgnoringBatteryOptimizations(): boolean;
  requestIgnoreBatteryOptimizations(): void;
}

const native = Platform.OS === "android" ? requireOptionalNativeModule<ApprovalWatcherNative>("ApprovalWatcher") : null;

export const approvalWatcher = {
  available: !!native,
  start: (baseUrl: string, token: string, instanceName: string, lang: string, intervalMs = 5000) => native?.start(baseUrl, token, instanceName, intervalMs, lang),
  stop: () => native?.stop(),
  isEnabled: () => native?.isEnabled() ?? false,
  setForeground: (foreground: boolean) => native?.setForeground(foreground),
  isIgnoringBatteryOptimizations: () => native?.isIgnoringBatteryOptimizations() ?? true,
  requestIgnoreBatteryOptimizations: () => native?.requestIgnoreBatteryOptimizations(),
};
