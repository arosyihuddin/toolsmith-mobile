/**
 * The mobile app is its own console: it keeps the list of Toolsmith runtime
 * instances (URL + API token) on the device and talks to the active runtime
 * directly. No console server is involved.
 */
import * as LocalAuthentication from "expo-local-authentication";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { normaliseServerUrl, setRuntime, type ActiveRuntime } from "../shared/connection";
import { request } from "../shared/http";
import type { DashboardSnapshot } from "../shared/types";
import { loadInstances, storage, type StoredInstance } from "./storage";

type Phase = "loading" | "locked" | "setup" | "ready";

export type Instance = StoredInstance;

export interface InstanceInput {
  name: string;
  baseUrl: string;
  /** Leave empty when editing to keep the stored token. */
  credential: string;
}

interface SessionValue {
  phase: Phase;
  instances: Instance[];
  instanceId: string | null;
  activeInstance: Instance | null;
  biometric: boolean;
  /** Verifies URL + token against the runtime (GET /api/dashboard). */
  verify: (baseUrl: string, credential: string) => Promise<ActiveRuntime>;
  addInstance: (input: InstanceInput) => Promise<Instance>;
  updateInstance: (id: string, input: InstanceInput) => Promise<void>;
  removeInstance: (id: string) => Promise<void>;
  selectInstance: (id: string) => Promise<void>;
  unlock: () => Promise<boolean>;
  setBiometric: (enabled: boolean) => Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [instances, setInstances] = useState<Instance[]>([]);
  const [instanceId, setInstanceId] = useState<string | null>(null);
  const [biometric, setBiometricState] = useState(false);

  /** Loads the token for `id` and makes it the runtime used by the API layer. */
  const activate = useCallback(async (list: Instance[], id: string | null) => {
    const target = list.find((i) => i.id === id) ?? list[0] ?? null;
    if (!target) {
      setRuntime(null);
      setInstanceId(null);
      await storage.setActiveId(null);
      return null;
    }
    const credential = (await storage.getCredential(target.id)) ?? "";
    setRuntime({ baseUrl: target.baseUrl, credential });
    setInstanceId(target.id);
    await storage.setActiveId(target.id);
    return target;
  }, []);

  useEffect(() => {
    (async () => {
      const stored = await loadInstances();
      setInstances(stored.instances);
      setBiometricState(stored.biometric);
      const active = await activate(stored.instances, stored.activeId);
      if (!active) setPhase("setup");
      else setPhase(stored.biometric ? "locked" : "ready");
    })().catch(() => setPhase("setup"));
  }, [activate]);

  const verify = useCallback(async (baseUrlInput: string, credential: string) => {
    const runtime = { baseUrl: normaliseServerUrl(baseUrlInput), credential: credential.trim() };
    if (!runtime.credential) throw new Error("Token API wajib diisi.");
    await request<DashboardSnapshot>("/api/dashboard", {}, runtime);
    return runtime;
  }, []);

  const persist = useCallback(async (list: Instance[]) => {
    setInstances(list);
    await storage.saveInstances(list);
  }, []);

  const addInstance = useCallback(async (input: InstanceInput) => {
    const runtime = await verify(input.baseUrl, input.credential);
    const instance: Instance = { id: newId(), name: input.name.trim() || "Toolsmith", baseUrl: runtime.baseUrl, createdAt: new Date().toISOString() };
    await storage.setCredential(instance.id, runtime.credential);
    const list = [...instances, instance];
    await persist(list);
    await activate(list, instance.id);
    setPhase("ready");
    return instance;
  }, [instances, verify, persist, activate]);

  const updateInstance = useCallback(async (id: string, input: InstanceInput) => {
    const current = instances.find((i) => i.id === id);
    if (!current) throw new Error("Instance tidak ditemukan.");
    const credential = input.credential.trim() || (await storage.getCredential(id)) || "";
    const runtime = await verify(input.baseUrl, credential);
    await storage.setCredential(id, runtime.credential);
    const list = instances.map((i) => (i.id === id ? { ...i, name: input.name.trim() || i.name, baseUrl: runtime.baseUrl } : i));
    await persist(list);
    if (id === instanceId) await activate(list, id);
  }, [instances, instanceId, verify, persist, activate]);

  const removeInstance = useCallback(async (id: string) => {
    await storage.setCredential(id, null);
    const list = instances.filter((i) => i.id !== id);
    await persist(list);
    const next = await activate(list, id === instanceId ? null : instanceId);
    if (!next) setPhase("setup");
  }, [instances, instanceId, persist, activate]);

  const selectInstance = useCallback(async (id: string) => {
    await activate(instances, id);
  }, [instances, activate]);

  const unlock = useCallback(async () => {
    const result = await LocalAuthentication.authenticateAsync({ promptMessage: "Buka Toolsmith", cancelLabel: "Batal" });
    if (result.success) setPhase("ready");
    return result.success;
  }, []);

  const setBiometric = useCallback(async (enabled: boolean) => {
    if (enabled) {
      const [hasHardware, enrolled] = await Promise.all([LocalAuthentication.hasHardwareAsync(), LocalAuthentication.isEnrolledAsync()]);
      if (!hasHardware || !enrolled) throw new Error("Perangkat ini belum punya sidik jari / Face ID yang terdaftar.");
      const check = await LocalAuthentication.authenticateAsync({ promptMessage: "Aktifkan kunci biometrik" });
      if (!check.success) return;
    }
    await storage.setBiometric(enabled);
    setBiometricState(enabled);
  }, []);

  const activeInstance = instances.find((i) => i.id === instanceId) ?? null;
  const value = useMemo<SessionValue>(
    () => ({ phase, instances, instanceId, activeInstance, biometric, verify, addInstance, updateInstance, removeInstance, selectInstance, unlock, setBiometric }),
    [phase, instances, instanceId, activeInstance, biometric, verify, addInstance, updateInstance, removeInstance, selectInstance, unlock, setBiometric],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession must be used inside SessionProvider");
  return value;
}
