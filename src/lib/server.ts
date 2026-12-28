/**
 * Server Mode helpers, mirroring toolsmith-console/src/features/server/shared.svelte.ts.
 */
import { Box, Cog, Globe, Layers, type LucideIcon } from "lucide-react-native";
import type { LogLevel, ServerService, ServiceSource, ServiceStatus } from "../shared/server";

export const SOURCES: ServiceSource[] = ["docker", "pm2", "nginx", "systemd"];

export const sourceMeta: Record<ServiceSource, { label: string; icon: LucideIcon }> = {
  docker: { label: "Docker", icon: Box },
  systemd: { label: "systemd", icon: Cog },
  pm2: { label: "PM2", icon: Layers },
  nginx: { label: "Nginx", icon: Globe },
};

export type Dot = "success" | "warning" | "danger" | "muted";
export const statusMeta: Record<ServiceStatus, { label: string; dot: Dot }> = {
  running: { label: "Running", dot: "success" },
  restarting: { label: "Restarting", dot: "warning" },
  failed: { label: "Gagal", dot: "danger" },
  stopped: { label: "Berhenti", dot: "muted" },
  exited: { label: "Selesai", dot: "muted" },
  unknown: { label: "Tak diketahui", dot: "muted" },
};

export function formatBytes(bytes: number | undefined): string {
  if (bytes === undefined || !Number.isFinite(bytes)) return "—";
  if (bytes < 1024 ** 2) return `${Math.round(bytes / 1024)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(0)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
}

/** Short duration such as "3h 4j" or "12m", like the console's shortDuration. */
export function shortDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "—";
  const d = Math.floor(seconds / 86400), h = Math.floor((seconds % 86400) / 3600), m = Math.floor((seconds % 3600) / 60);
  if (d) return `${d}h ${h}j`;
  if (h) return `${h}j ${m}m`;
  if (m) return `${m}m`;
  return `${Math.floor(seconds)}d`;
}

export function formatUptime(startedAt: string | undefined, now = Date.now()): string {
  if (!startedAt) return "—";
  return shortDuration((now - new Date(startedAt).getTime()) / 1000);
}

export function formatPorts(service: ServerService): string {
  return service.ports.map((p) => (p.targetPort && p.targetPort !== p.port ? `${p.port}→${p.targetPort}` : String(p.port)) + (p.protocol === "udp" ? "/udp" : "")).join(", ");
}

/** Problems first, then running, then the rest; alphabetical inside each. */
export function serviceOrder(a: ServerService, b: ServerService): number {
  const rank = (s: ServerService) => (s.status === "failed" ? 0 : s.status === "restarting" ? 1 : s.status === "running" ? 2 : 3);
  return rank(a) - rank(b) || a.name.localeCompare(b.name);
}

export const isProblem = (s: ServerService) => s.status === "failed" || s.status === "restarting";
export const isStopped = (s: ServerService) => s.status === "stopped" || s.status === "exited";

/** The one detail that tells rows apart: compose project, scope, namespace or upstream. */
export function secondary(s: ServerService): string {
  if (s.source === "docker") return s.group ?? s.description ?? "";
  if (s.source === "systemd") return (s.group === "user" ? "user, " : "") + (s.description ?? "");
  return [s.group, s.description].filter(Boolean).join(", ");
}

export function levelColor(level: LogLevel | undefined, t: { danger: string; warning: string; fgMuted: string; fgFaint: string }): string {
  return level === "error" ? t.danger : level === "warn" ? t.warning : level === "debug" ? t.fgFaint : t.fgMuted;
}

/** Last service list, so a detail screen can draw at once before it refreshes. */
const cache = new Map<string, ServerService>();
export const serviceCache = {
  put: (list: ServerService[]) => { for (const s of list) cache.set(s.id, s); },
  get: (id: string) => cache.get(id),
};

/** Hand-off from a service detail to the server log screen ("Buka di Log server"). */
let pendingLogIds: string[] = [];
export const logSelection = {
  open(ids: string[]) { pendingLogIds = ids.slice(0, 6); },
  take(): string[] { const ids = pendingLogIds; pendingLogIds = []; return ids; },
};

/** Runtimes from before Server Mode answer 404 for /api/server/*. */
export const SERVER_UNSUPPORTED = "Runtime ini belum mendukung Server Mode. Perbarui Toolsmith MCP di komputer runtime ke versi yang punya Server Mode.";
export function serverError(error: unknown, fallback: string): string {
  if (error && typeof error === "object" && "status" in error && Number((error as { status: unknown }).status) === 404) return SERVER_UNSUPPORTED;
  return error instanceof Error ? error.message : fallback;
}

/** "dalam 3j 4m", "5m lalu", like the console's relativeTime. */
export function relativeTime(iso: string | undefined, now = Date.now()): string {
  if (!iso) return "";
  const seconds = (new Date(iso).getTime() - now) / 1000;
  if (!Number.isFinite(seconds)) return "";
  if (Math.abs(seconds) < 60) return seconds >= 0 ? "sebentar lagi" : "baru saja";
  return seconds >= 0 ? `dalam ${shortDuration(seconds)}` : `${shortDuration(-seconds)} lalu`;
}
