/**
 * Update check against the latest GitHub release of toolsmith-mobile.
 * The app is installed from release APKs, so a newer tag means a newer build.
 * Automatic checks run at most every 12 hours; the result is kept on the device.
 */
import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";
import { useCallback, useEffect, useState } from "react";
import { Platform } from "react-native";

const LATEST = "https://api.github.com/repos/arosyihuddin/toolsmith-mobile/releases/latest";
const KEY = "toolsmith.updateCheck";
const INTERVAL_MS = 12 * 60 * 60 * 1000;

export interface UpdateInfo {
  current: string;
  latest: string;
  available: boolean;
  notes: string;
  pageUrl: string;
  /** Android APK download, when the release has one. */
  apkUrl: string | null;
  publishedAt: string | null;
  checkedAt: string;
}

export const appVersion = () => Constants.expoConfig?.version ?? "0.0.0";

/** Compares dotted versions: 1 if a > b, -1 if a < b, 0 if equal. */
export function compareVersions(a: string, b: string): number {
  const pa = a.replace(/^v/i, "").split(/[.-]/).map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, "").split(/[.-]/).map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

export async function fetchLatest(): Promise<UpdateInfo> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  let response: Response;
  try {
    response = await fetch(LATEST, { headers: { accept: "application/vnd.github+json" }, signal: controller.signal });
  } catch {
    throw new Error("Tidak bisa menghubungi GitHub. Periksa koneksi internet HP.");
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) throw new Error(response.status === 403 ? "Batas pengecekan GitHub tercapai. Coba lagi nanti." : `GitHub membalas HTTP ${response.status}.`);
  const release = (await response.json()) as {
    tag_name: string; body?: string; html_url: string; published_at?: string;
    assets?: { name: string; browser_download_url: string }[];
  };
  const current = appVersion();
  const latest = release.tag_name.replace(/^v/i, "");
  const apk = release.assets?.find((a) => /arm64.*\.apk$/i.test(a.name)) ?? release.assets?.find((a) => a.name.endsWith(".apk"));
  const info: UpdateInfo = {
    current,
    latest,
    available: compareVersions(latest, current) > 0,
    notes: (release.body ?? "").trim(),
    pageUrl: release.html_url,
    apkUrl: Platform.OS === "android" ? apk?.browser_download_url ?? null : null,
    publishedAt: release.published_at ?? null,
    checkedAt: new Date().toISOString(),
  };
  void SecureStore.setItemAsync(KEY, JSON.stringify(info)).catch(() => undefined);
  return info;
}

async function cached(): Promise<UpdateInfo | null> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    if (!raw) return null;
    const info = JSON.parse(raw) as UpdateInfo;
    // An app update since the last check changes the answer.
    return { ...info, current: appVersion(), available: compareVersions(info.latest, appVersion()) > 0 };
  } catch {
    return null;
  }
}

/** Last known result; checks GitHub when it is older than 12 hours (or on `check()`). */
export function useUpdateCheck() {
  const [info, setInfo] = useState<UpdateInfo | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");

  const check = useCallback(async () => {
    setChecking(true);
    setError("");
    try {
      setInfo(await fetchLatest());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void cached().then((last) => {
      if (!active) return;
      if (last) setInfo(last);
      if (!last || Date.now() - Date.parse(last.checkedAt) > INTERVAL_MS) {
        void fetchLatest().then((next) => { if (active) setInfo(next); }).catch(() => undefined);
      }
    });
    return () => { active = false; };
  }, []);

  return { info, checking, error, check };
}
