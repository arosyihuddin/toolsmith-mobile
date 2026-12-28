/**
 * Console mode per instance, like the console: Full shows everything; Server
 * focuses on managing the machine (services, logs, resources, ports, terminal,
 * files). The web console keeps it in its own database; the app has none, so
 * it is kept on this device, per instance.
 */
import * as SecureStore from "expo-secure-store";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useSession } from "./SessionProvider";

export type ConsoleMode = "full" | "server";
const key = (id: string) => "toolsmith.consoleMode." + id;

const Ctx = createContext<{ mode: ConsoleMode; isServer: boolean; setMode: (m: ConsoleMode) => void }>({ mode: "full", isServer: false, setMode: () => undefined });

export function ConsoleModeProvider({ children }: { children: ReactNode }) {
  const { instanceId } = useSession();
  const [mode, setState] = useState<ConsoleMode>("full");

  useEffect(() => {
    setState("full");
    if (!instanceId) return;
    let active = true;
    void SecureStore.getItemAsync(key(instanceId)).then((v) => { if (active && v === "server") setState("server"); }).catch(() => undefined);
    return () => { active = false; };
  }, [instanceId]);

  const setMode = useCallback((m: ConsoleMode) => {
    setState(m);
    if (instanceId) void SecureStore.setItemAsync(key(instanceId), m).catch(() => undefined);
  }, [instanceId]);

  return <Ctx.Provider value={{ mode, isServer: mode === "server", setMode }}>{children}</Ctx.Provider>;
}

export const useConsoleMode = () => useContext(Ctx);
