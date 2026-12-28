/**
 * request/postJson for the synced brain.ts. The console addresses each
 * instance as /control/v1/instances/<id>/runtime/<path>; the app has no
 * control plane, so the path goes straight to that instance's runtime with
 * the token stored for it. Pairing needs this to read projects on a second
 * instance (the hub) while another one is active.
 */
import { loadInstances, storage } from "../session/storage";
import type { ActiveRuntime } from "./connection";
import { request as runtimeRequest } from "./http";

const PREFIX = /^\/control\/v1\/instances\/([^/]+)\/runtime(\/.*)$/;

async function target(url: string): Promise<{ path: string; runtime?: ActiveRuntime }> {
  const match = PREFIX.exec(url);
  if (!match) return { path: url };
  const id = decodeURIComponent(match[1]);
  const { instances } = await loadInstances();
  const instance = instances.find((i) => i.id === id);
  if (!instance) throw new Error("Instance tidak ditemukan di HP ini.");
  const credential = (await storage.getCredential(id)) ?? "";
  return { path: match[2], runtime: { baseUrl: instance.baseUrl, credential } };
}

export async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const { path, runtime } = await target(url);
  return runtimeRequest<T>(path, init, runtime);
}

export function postJson<T>(url: string, body?: unknown): Promise<T> {
  return request<T>(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
