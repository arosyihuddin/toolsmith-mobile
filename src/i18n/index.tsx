/**
 * Two languages: Indonesian (source strings) and English.
 *
 * The UI is written in Indonesian. `tr()` maps an Indonesian string to English
 * when English is active: exact entries first (en.ts), then patterns for
 * strings with values in them, then " · "-separated parts one by one.
 * Text components translate their string children, Alert.alert is patched
 * once, so most call sites need no change. Untranslated strings stay as-is.
 */
import * as SecureStore from "expo-secure-store";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Alert, type AlertButton } from "react-native";
import { EN, EN_PATTERNS } from "./en";

export type Lang = "id" | "en";
export type LangPref = "system" | Lang;

const PREF_KEY = "toolsmith.language";

function systemLang(): Lang {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale ?? "";
    return locale.toLowerCase().startsWith("id") || locale.toLowerCase().startsWith("in") ? "id" : "en";
  } catch {
    return "id";
  }
}

let current: Lang = "id";
export const currentLang = () => current;

const cache = new Map<string, string>();

function translateOne(s: string): string {
  const exact = EN[s];
  if (exact !== undefined) return exact;
  const trimmed = s.trim();
  if (trimmed !== s && EN[trimmed] !== undefined) return s.replace(trimmed, EN[trimmed]);
  for (const [re, to] of EN_PATTERNS) {
    const m = s.match(re);
    if (!m) continue;
    // Captured values can hold translatable text too ("mulai 5 dtk lalu").
    const groups = m.slice(1).map((g) => (g && g.length < s.length ? tr(g) : g ?? ""));
    const replaced = typeof to === "function" ? to(m[0], ...groups) : to.replace(/\$(\d)/g, (_x, i) => groups[Number(i) - 1] ?? "");
    return s.slice(0, m.index) + replaced + s.slice((m.index ?? 0) + m[0].length);
  }
  return s;
}

/** Translate an Indonesian UI string into the active language. */
export function tr(s: string): string {
  if (current === "id" || !s || !/[A-Za-z]/.test(s)) return s;
  const hit = cache.get(s);
  if (hit !== undefined) return hit;
  let out = translateOne(s);
  if (out === s && s.includes(" · ")) out = s.split(" · ").map(translateOne).join(" · ");
  if (out === s && s.includes("\n")) out = s.split("\n").map((l) => tr(l)).join("\n");
  cache.set(s, out);
  return out;
}

/** Translate string children (also inside arrays) of a Text element. */
export function trChildren(children: ReactNode): ReactNode {
  if (current === "id") return children;
  if (typeof children === "string") return tr(children);
  if (Array.isArray(children)) {
    // Join adjacent plain strings/numbers so "Ln " + line style fragments still match patterns.
    const allPrimitive = children.every((c) => typeof c === "string" || typeof c === "number");
    if (allPrimitive) return tr(children.join(""));
    return children.map((c) => (typeof c === "string" ? tr(c) : c));
  }
  return children;
}

// Alert texts go through tr() as well.
const originalAlert = Alert.alert.bind(Alert);
Alert.alert = (title: string, message?: string, buttons?: AlertButton[], options?: Parameters<typeof Alert.alert>[3]) =>
  originalAlert(tr(title), message ? tr(message) : message, buttons?.map((b) => ({ ...b, text: b.text ? tr(b.text) : b.text })), options);

interface I18nValue { lang: Lang; pref: LangPref; setPref: (p: LangPref) => void; t: typeof tr }
const I18nContext = createContext<I18nValue>({ lang: "id", pref: "system", setPref: () => undefined, t: tr });

export function I18nProvider({ children }: { children: ReactNode }) {
  const [pref, setPrefState] = useState<LangPref>("system");
  const [ready, setReady] = useState(false);
  const lang: Lang = pref === "system" ? systemLang() : pref;
  current = lang;

  useEffect(() => {
    void SecureStore.getItemAsync(PREF_KEY).then((v) => {
      if (v === "id" || v === "en" || v === "system") setPrefState(v);
    }).catch(() => undefined).finally(() => setReady(true));
  }, []);

  const setPref = useCallback((p: LangPref) => {
    cache.clear();
    setPrefState(p);
    void SecureStore.setItemAsync(PREF_KEY, p).catch(() => undefined);
  }, []);

  const value = useMemo(() => ({ lang, pref, setPref, t: tr }), [lang, pref, setPref]);
  if (!ready) return null;
  // Re-mount the tree on a language change so every screen renders again.
  return <I18nContext.Provider value={value}><LangKey key={lang}>{children}</LangKey></I18nContext.Provider>;
}

function LangKey({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export const useI18n = () => useContext(I18nContext);
