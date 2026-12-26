/**
 * Mobile counterpart of toolsmith-console/src/lib/api/http.ts.
 * Same exports; adds the runtime Bearer token and turns network failures
 * into a message that points at Tailscale.
 */
import { authHeaders, type ActiveRuntime } from "./connection";
import { runtimeUrl } from "./runtime-url";

export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

const TIMEOUT_MS = 15000;

/**
 * Typed JSON request helper. Throws ApiError using the server-provided message.
 * `runtime` overrides the active instance (used to verify a new instance).
 */
export async function request<T>(url: string, init: RequestInit = {}, runtime?: ActiveRuntime): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(runtime ? runtime.baseUrl + url : runtimeUrl(url), {
      ...init,
      headers: { ...authHeaders(runtime), ...(init.headers as Record<string, string> | undefined) },
      signal: init.signal ?? controller.signal,
    });
  } catch (error) {
    throw new ApiError(
      error instanceof Error && error.name === "AbortError"
        ? "Runtime tidak merespons. Pastikan Tailscale di HP aktif dan Toolsmith berjalan."
        : "Runtime tidak terjangkau. Pastikan Tailscale di HP aktif dan alamatnya benar.",
      0,
    );
  } finally {
    clearTimeout(timer);
  }
  const data = (await response.json().catch(() => ({}))) as { error?: string | { code?: string; message?: string } } & Record<string, unknown>;
  if (!response.ok) {
    const message =
      response.status === 401
        ? "Token ditolak runtime. Periksa token API instance ini."
        : typeof data.error === "string"
          ? data.error
          : data.error?.message ?? `Request failed (${response.status})`;
    throw new ApiError(message, response.status);
  }
  return data as T;
}

export function postJson<T>(url: string, body?: unknown): Promise<T> {
  return request<T>(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}
