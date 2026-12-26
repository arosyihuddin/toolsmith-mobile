/**
 * Device storage. Everything goes into expo-secure-store (iOS Keychain /
 * Android Keystore). Instance metadata lives in one entry; each runtime token
 * lives in its own entry so it is only read when that instance is used.
 */
import * as SecureStore from "expo-secure-store";

export interface StoredInstance {
  id: string;
  name: string;
  baseUrl: string;
  createdAt: string;
}

const KEYS = {
  instances: "toolsmith.instances",
  activeId: "toolsmith.activeInstance",
  biometric: "toolsmith.biometricLock",
  credential: (id: string) => "toolsmith.credential." + id,
} as const;

const options: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

async function set(key: string, value: string | null) {
  if (value === null) await SecureStore.deleteItemAsync(key, options);
  else await SecureStore.setItemAsync(key, value, options);
}

export async function loadInstances(): Promise<{ instances: StoredInstance[]; activeId: string | null; biometric: boolean }> {
  const [raw, activeId, biometric] = await Promise.all([
    SecureStore.getItemAsync(KEYS.instances, options),
    SecureStore.getItemAsync(KEYS.activeId, options),
    SecureStore.getItemAsync(KEYS.biometric, options),
  ]);
  let instances: StoredInstance[] = [];
  try { instances = raw ? (JSON.parse(raw) as StoredInstance[]) : []; } catch { instances = []; }
  return { instances, activeId, biometric: biometric === "1" };
}

export const storage = {
  saveInstances: (list: StoredInstance[]) => set(KEYS.instances, JSON.stringify(list)),
  setActiveId: (id: string | null) => set(KEYS.activeId, id),
  setBiometric: (v: boolean) => set(KEYS.biometric, v ? "1" : null),
  getCredential: (id: string) => SecureStore.getItemAsync(KEYS.credential(id), options),
  setCredential: (id: string, value: string | null) => set(KEYS.credential(id), value),
};
