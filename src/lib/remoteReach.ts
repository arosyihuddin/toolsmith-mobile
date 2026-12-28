/**
 * Can this phone reach the runtime computer directly?
 *
 * The TailRemote viewer page comes through the Toolsmith runtime, but its
 * video is WebRTC sent straight between the phone and the computer (no relay),
 * so the phone must reach one of the computer's own addresses: the same
 * Wi-Fi/LAN, or Tailscale on the phone.
 *
 * The check opens TailRemote's Direct Network port on each candidate address
 * (any HTTP answer, even 401/403, means the address is reachable). It tests
 * TCP, while the video uses UDP on another port, so a firewall that lets the
 * port through but drops UDP still passes; the usual cases (other network,
 * Tailscale off, a firewall that only trusts Tailscale) are caught.
 */
import type { SystemTelemetry } from "../shared/types";

export type ReachKind = "lan" | "tailscale" | "public";

export interface ReachResult {
  /** Addresses that answered, best first (LAN, then Tailscale, then public). */
  reachable: { address: string; kind: ReachKind }[];
  /** Addresses that were tried. */
  tried: { address: string; kind: ReachKind }[];
}

const SKIP_INTERFACE = /^(docker|br-|veth|virbr|lo|vmnet|vboxnet|cni|flannel|podman|lxc|lxd)/i;

function isTailscale(ip: string) {
  const [a, b] = ip.split(".").map(Number);
  return a === 100 && b >= 64 && b <= 127;
}

function kindOf(ip: string, scope: string): ReachKind | null {
  if (isTailscale(ip)) return "tailscale";
  if (scope === "private") return "lan";
  if (scope === "public") return "public";
  return null;
}

/** Kind of a bare IPv4 address (private ranges count as LAN). */
export function kindOfAddress(ip: string): ReachKind {
  if (isTailscale(ip)) return "tailscale";
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ? "lan" : "public";
}

const ORDER: Record<ReachKind, number> = { lan: 0, tailscale: 1, public: 2 };

/** IPv4 addresses worth trying, from the dashboard's network list. */
export function candidateAddresses(system: SystemTelemetry): { address: string; kind: ReachKind }[] {
  const seen = new Set<string>();
  const out: { address: string; kind: ReachKind }[] = [];
  for (const a of system.network?.addresses ?? []) {
    if (a.family !== "IPv4" && a.family !== "ipv4" && a.family !== "4") continue;
    if (SKIP_INTERFACE.test(a.interface)) continue;
    const kind = kindOf(a.address, a.scope);
    if (!kind || seen.has(a.address)) continue;
    seen.add(a.address);
    out.push({ address: a.address, kind });
  }
  return out.sort((x, y) => ORDER[x.kind] - ORDER[y.kind]);
}

async function answers(address: string, port: number, timeoutMs: number): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    await fetch(`http://${address}:${port}/api/status`, { method: "GET", cache: "no-store", signal: controller.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function probeReach(candidates: { address: string; kind: ReachKind }[], port: number, timeoutMs = 2500): Promise<ReachResult> {
  const results = await Promise.all(candidates.map(async (c) => ({ c, ok: await answers(c.address, port, timeoutMs) })));
  return { reachable: results.filter((r) => r.ok).map((r) => r.c), tried: candidates };
}
