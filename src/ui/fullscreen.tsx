/**
 * Full-screen (immersive) mode: hides the Android status bar and navigation
 * bar; a swipe from the edge shows them for a moment. On by default, can be
 * turned off in More > Settings.
 */
import * as SecureStore from "expo-secure-store";
import { NavigationBar } from "expo-navigation-bar";
import { setStatusBarHidden, StatusBar } from "expo-status-bar";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { AppState } from "react-native";

const KEY = "toolsmith.fullscreen";
const Ctx = createContext<{ fullscreen: boolean; setFullscreen: (v: boolean) => void }>({ fullscreen: true, setFullscreen: () => undefined });

export function FullscreenProvider({ children }: { children: ReactNode }) {
  const [fullscreen, setState] = useState(true);
  // Remount the bars after the app comes back, so Android hides them again.
  const [epoch, setEpoch] = useState(0);
  useEffect(() => {
    void SecureStore.getItemAsync(KEY).then((v) => { if (v === "0") setState(false); }).catch(() => undefined);
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") setEpoch((n) => n + 1); });
    return () => sub.remove();
  }, []);
  const setFullscreen = useCallback((v: boolean) => {
    setState(v);
    void SecureStore.setItemAsync(KEY, v ? "1" : "0").catch(() => undefined);
  }, []);
  return (
    <Ctx.Provider value={{ fullscreen, setFullscreen }}>
      {children}
      <SystemBars key={epoch} hidden={fullscreen} />
    </Ctx.Provider>
  );
}

function SystemBars({ hidden }: { hidden: boolean }) {
  useEffect(() => { NavigationBar.setHidden(hidden); setStatusBarHidden(hidden, "fade"); }, [hidden]);
  return <><StatusBar hidden={hidden} /><NavigationBar hidden={hidden} /></>;
}

export const useFullscreen = () => useContext(Ctx);
