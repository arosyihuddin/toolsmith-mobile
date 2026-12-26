import { Alert } from "react-native";

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return "–";
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return s + " dtk lalu";
  if (s < 3600) return Math.round(s / 60) + " mnt lalu";
  if (s < 86400) return Math.round(s / 3600) + " jam lalu";
  return Math.round(s / 86400) + " hari lalu";
}

export function bytes(n: number | null | undefined): string {
  if (n === null || n === undefined) return "–";
  if (n < 1024) return n + " B";
  const units = ["KB", "MB", "GB", "TB"];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return v.toFixed(v < 10 ? 1 : 0) + " " + units[i];
}

export const lines = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);

/** Runs an async action and shows the error in an alert. */
export async function attempt<T>(action: () => Promise<T>, title = "Gagal"): Promise<T | undefined> {
  try {
    return await action();
  } catch (e) {
    Alert.alert(title, e instanceof Error ? e.message : String(e));
    return undefined;
  }
}
