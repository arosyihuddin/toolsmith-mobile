/**
 * In-memory connection state used by the shared API layer. The instances
 * provider (src/session) loads the active instance from secure storage and
 * keeps this in sync; API modules only read it. The app talks to the Toolsmith
 * MCP runtime directly, so there is no console server in between.
 */
export interface ActiveRuntime {
  /** Runtime base URL without trailing slash, e.g. http://100.100.199.119:48766 */
  baseUrl: string;
  /** Runtime API token (TOOLSMITH_API_TOKEN), sent as `Authorization: Bearer`. */
  credential: string;
}

let active: ActiveRuntime | null = null;

export function getRuntime(): ActiveRuntime | null {
  return active;
}

export function setRuntime(runtime: ActiveRuntime | null): void {
  active = runtime;
}

/** Headers every runtime request needs. */
export function authHeaders(runtime: ActiveRuntime | null = active): Record<string, string> {
  return runtime?.credential ? { authorization: "Bearer " + runtime.credential } : {};
}

function ipv4(host: string): number[] | null {
  const parts = host.split(".");
  if (parts.length !== 4) return null;
  const nums = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : NaN));
  return nums.every((n) => n >= 0 && n <= 255) ? nums : null;
}

/**
 * Hosts where plain HTTP is acceptable: Tailscale addresses (traffic is already
 * encrypted by WireGuard), loopback and private LAN ranges.
 */
export function isPrivateHost(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".ts.net") || h === "::1" || h.startsWith("fd7a:115c:a1e0:")) return true;
  const ip = ipv4(h);
  if (!ip) return false;
  const [a, b] = ip;
  return (
    (a === 100 && b >= 64 && b <= 127) || // Tailscale CGNAT 100.64.0.0/10
    a === 127 ||
    a === 10 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

/**
 * Normalises user input to a base URL. Without a scheme, Tailscale/LAN IPs
 * default to http:// (the console serves plain HTTP there) and names to https://.
 */
export function normaliseServerUrl(input: string): string {
  let value = input.trim().replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(value)) {
    const host = value.split("/")[0].replace(/:\d+$/, "");
    const plain = ipv4(host) !== null || host === "localhost";
    value = (plain && isPrivateHost(host) ? "http://" : "https://") + value;
  }
  // React Native's URL polyfill is incomplete, so parse by hand.
  const match = /^(https?):\/\/([^/?#@\s]+)(\/[^?#\s]*)?$/i.exec(value);
  if (!match) throw new Error("URL tidak valid. Contoh: 100.100.199.119:48766 atau https://era.tailnet.ts.net");
  const scheme = match[1].toLowerCase();
  const authority = match[2].toLowerCase();
  const path = (match[3] ?? "").replace(/\/+$/, "");
  const hostname = authority.startsWith("[") ? authority.slice(0, authority.indexOf("]") + 1) : authority.replace(/:\d+$/, "");
  const port = authority.slice(hostname.length);
  if (port && !/^:\d{1,5}$/.test(port)) throw new Error("Port pada URL tidak valid.");
  if (scheme === "http" && !isPrivateHost(hostname)) {
    throw new Error("HTTP biasa hanya diizinkan untuk alamat Tailscale atau jaringan lokal. Gunakan https://.");
  }
  return `${scheme}://${authority}${path}`;
}
