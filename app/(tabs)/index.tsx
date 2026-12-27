/**
 * Overview, mirroring toolsmith-console/src/pages/Overview.svelte: host header,
 * pending approvals first, key numbers, recent activity and projects, resource
 * charts, then host detail panels (system, GPU & storage, runtime & network, risk).
 */
import { router } from "expo-router";
import { ArrowRight, FolderGit2, ShieldCheck } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Pressable, RefreshControl, StyleSheet, useWindowDimensions, View } from "react-native";
import Svg, { Line, Polyline } from "react-native-svg";
import { useApprovals } from "../../src/approvals/ApprovalsProvider";
import { PendingRow } from "../../src/approvals/ApprovalViews";
import { useResource } from "../../src/hooks/useResource";
import { timeAgo } from "../../src/lib/format";
import { useSession } from "../../src/session/SessionProvider";
import { dashboardApi, logsApi, projectsApi } from "../../src/shared/api";
import type { RiskLevel, SystemTelemetry } from "../../src/shared/types";
import { radius, space, useTheme } from "../../src/theme";
import { Badge, Card, Notice, Row, Screen, Skeleton, Text } from "../../src/ui";

const uptimeLabel = (seconds?: number) => {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return "—";
  const d = Math.floor(seconds / 86400), h = Math.floor((seconds % 86400) / 3600), m = Math.floor((seconds % 3600) / 60);
  return [d ? `${d}h` : "", `${h}j`, `${m}m`].filter(Boolean).join(" ");
};
const gib = (b?: number) => (b == null ? null : b / 1024 ** 3);
const nf = new Intl.NumberFormat();
const logTone = (s: string) => (s === "success" ? "success" : s === "error" ? "danger" : "warning");

type Sample = { cpu: number | null; mem: number | null; gpu: number | null };

function SectionHead({ title, link, onPress }: { title: string; link?: string; onPress?: () => void }) {
  const t = useTheme();
  return (
    <Row style={{ justifyContent: "space-between", marginTop: space(3) }}>
      <Text size="lg" weight="600">{title}</Text>
      {link ? (
        <Pressable onPress={onPress} hitSlop={8}>
          <Row style={{ gap: 3 }}><Text size="sm" tone="subtle">{link}</Text><ArrowRight size={14} color={t.fgSubtle} /></Row>
        </Pressable>
      ) : null}
    </Row>
  );
}

/** Grid of cells separated by hairlines, like the console's stat strip. */
function CellGrid({ cells, columns }: { cells: React.ReactNode[]; columns: number }) {
  const t = useTheme();
  return (
    <View style={{ borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: t.line, backgroundColor: t.line, overflow: "hidden", flexDirection: "row", flexWrap: "wrap", gap: StyleSheet.hairlineWidth }}>
      {cells.map((cell, i) => (
        <View key={i} style={{ width: `${100 / columns}%`, flexGrow: 1, flexBasis: `${100 / columns - 1}%`, backgroundColor: t.surfaceRaised }}>{cell}</View>
      ))}
    </View>
  );
}

function Stat({ label, value, onPress }: { label: string; value: string; onPress?: () => void }) {
  const t = useTheme();
  return (
    <Pressable disabled={!onPress} onPress={onPress} style={({ pressed }) => ({ paddingHorizontal: space(4), paddingVertical: space(3.5), backgroundColor: pressed ? t.surfaceHover : "transparent", gap: 4 })}>
      <Text size="sm" tone="subtle" numberOfLines={1}>{label}</Text>
      <Text size="xl" weight="600" numberOfLines={1}>{value}</Text>
    </Pressable>
  );
}

function Spark({ label, note, value, points, color }: { label: string; note: string; value: number | null; points: (number | null)[]; color: string }) {
  const t = useTheme();
  const coords = points.map((v, i) => (v == null ? null : `${points.length < 2 ? 0 : (i / (points.length - 1)) * 100},${40 - (v / 100) * 38}`)).filter(Boolean).join(" ");
  return (
    <View style={{ paddingHorizontal: space(4), paddingTop: space(3.5), paddingBottom: space(3) }}>
      <Row style={{ justifyContent: "space-between", alignItems: "baseline" }}>
        <Text weight="500">{label}</Text>
        <Text size="lg" weight="600">{value == null ? "—" : value.toFixed(0) + "%"}</Text>
      </Row>
      <Text size="xs" tone="faint" numberOfLines={1}>{note}</Text>
      <Svg viewBox="0 0 100 40" preserveAspectRatio="none" width="100%" height={64} style={{ marginTop: space(2) }}>
        <Line x1="0" x2="100" y1="39.5" y2="39.5" stroke={t.line} strokeWidth={1} />
        {points.filter((p) => p != null).length > 1 ? <Polyline points={coords} fill="none" stroke={color} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" /> : null}
      </Svg>
    </View>
  );
}

function Panel({ title, tag, children }: { title: string; tag?: string; children: React.ReactNode }) {
  return (
    <Card style={{ gap: space(3) }}>
      <Row style={{ justifyContent: "space-between" }}>
        <Text weight="600">{title}</Text>
        {tag ? <Badge label={tag} tone="success" /> : null}
      </Row>
      {children}
    </Card>
  );
}

function KV({ label, value }: { label: string; value?: string | number | null }) {
  return (
    <View style={{ flexBasis: "48%", flexGrow: 1, gap: 2 }}>
      <Text size="xs" tone="faint">{label}</Text>
      <Text size="sm" weight="500" numberOfLines={1}>{value == null || value === "" ? "—" : String(value)}</Text>
    </View>
  );
}

function Bar({ value, color }: { value: number | null; color: string }) {
  const t = useTheme();
  return (
    <View style={{ height: 6, borderRadius: radius.pill, backgroundColor: t.surfaceHover, overflow: "hidden" }}>
      <View style={{ width: `${Math.max(0, Math.min(100, value ?? 0))}%`, height: 6, borderRadius: radius.pill, backgroundColor: color }} />
    </View>
  );
}

function SystemPanel({ system, transport }: { system: SystemTelemetry; transport?: string }) {
  const t = useTheme();
  return (
    <Panel title="System" tag="LIVE">
      <View style={{ borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, borderColor: t.line, backgroundColor: t.surface, padding: space(3), gap: 2 }}>
        <Text size="xs" tone="faint">Host</Text>
        <Text weight="500" numberOfLines={1}>{system.os?.hostname ?? "—"}</Text>
        <Text size="sm" tone="subtle" numberOfLines={1}>{system.os?.pretty_name ?? system.os?.platform ?? "—"} · {system.os?.architecture ?? "—"}</Text>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: space(3), columnGap: space(3) }}>
        <KV label="Kernel" value={system.os?.kernel} />
        <KV label="Desktop" value={system.desktop?.environment} />
        <KV label="Display" value={system.desktop?.display_server} />
        <KV label="Transport" value={transport} />
      </View>
    </Panel>
  );
}

function StoragePanel({ system }: { system: SystemTelemetry }) {
  const t = useTheme();
  const devices = system.gpu?.devices ?? [];
  const gpu = devices[0];
  const disk = system.disk;
  return (
    <Panel title="GPU & Storage" tag="LIVE">
      {gpu ? (
        <View style={{ borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, borderColor: t.line, backgroundColor: t.surface, padding: space(3), gap: space(2) }}>
          <Row style={{ justifyContent: "space-between" }}>
            <Text size="sm" tone="subtle">GPU{devices.length > 1 ? ` · ${devices.length} devices` : ""}</Text>
            <Text size="sm" weight="500" numberOfLines={1} style={{ flexShrink: 1 }}>{gpu.name ?? "Unknown GPU"}</Text>
          </Row>
          <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: space(2) }}>
            <KV label="Util" value={gpu.utilization_gpu_percent == null ? null : gpu.utilization_gpu_percent + "%"} />
            <KV label="Temp" value={gpu.temperature_c == null ? null : gpu.temperature_c + "°C"} />
            <KV label="VRAM" value={gpu.memory_used_mib == null ? null : `${gpu.memory_used_mib} / ${gpu.memory_total_mib ?? "—"} MiB`} />
            <KV label="Power" value={gpu.power_draw_w == null ? null : gpu.power_draw_w + " W"} />
          </View>
        </View>
      ) : (
        <View style={{ borderRadius: radius.md, borderWidth: 1, borderStyle: "dashed", borderColor: t.line, padding: space(4), alignItems: "center" }}>
          <Text size="sm" tone="subtle">Tidak ada telemetri GPU.</Text>
        </View>
      )}
      <View style={{ gap: space(2) }}>
        <Row style={{ justifyContent: "space-between" }}>
          <Text size="sm" tone="muted">Disk {disk?.path ?? ""}</Text>
          <Text size="sm" tone="subtle">{gib(disk?.used_bytes)?.toFixed(1) ?? "—"} / {gib(disk?.total_bytes)?.toFixed(1) ?? "—"} GiB</Text>
        </Row>
        <Bar value={disk?.usage_percent ?? null} color={(disk?.usage_percent ?? 0) > 90 ? t.danger : t.accent} />
      </View>
    </Panel>
  );
}

function RuntimePanel({ system }: { system: SystemTelemetry }) {
  const t = useTheme();
  const runtimes = Object.entries(system.runtime ?? {});
  const interfaces = system.network?.interfaces ?? [];
  const up = interfaces.filter((n) => n.up).length;
  const box = { borderRadius: radius.sm, borderWidth: StyleSheet.hairlineWidth, borderColor: t.line, backgroundColor: t.surface, paddingHorizontal: space(2.5), paddingVertical: space(2) };
  return (
    <Panel title="Runtime & Network" tag="LIVE">
      <Row style={{ justifyContent: "space-between" }}>
        <Text size="xs" tone="faint" weight="600" style={{ textTransform: "uppercase", letterSpacing: 0.6 }}>Runtimes</Text>
        <Text size="xs" tone="faint">{runtimes.length}</Text>
      </Row>
      <View style={{ gap: space(1.5) }}>
        {runtimes.length === 0 ? <Text size="sm" tone="subtle">Tidak ada runtime terdeteksi.</Text> : runtimes.map(([name, version]) => (
          <Row key={name} style={[box, { justifyContent: "space-between" }]}>
            <Text size="sm" tone="subtle" numberOfLines={1} style={{ flexShrink: 1 }}>{name}</Text>
            <Text size="sm" weight="500" tone="muted">{version ?? "tidak terpasang"}</Text>
          </Row>
        ))}
      </View>
      <Row style={{ justifyContent: "space-between", marginTop: space(1) }}>
        <Text size="xs" tone="faint" weight="600" style={{ textTransform: "uppercase", letterSpacing: 0.6 }}>Network interfaces</Text>
        <Text size="xs" tone="faint">{up} / {interfaces.length} up</Text>
      </Row>
      <View style={{ gap: space(1.5) }}>
        {interfaces.map((n) => (
          <Row key={n.name} style={[box, { justifyContent: "space-between" }]}>
            <Row style={{ gap: space(2), flexShrink: 1 }}>
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: n.up ? t.success : t.fgFaint }} />
              <Text size="sm" numberOfLines={1} style={{ flexShrink: 1 }}>{n.name}</Text>
            </Row>
            <Text size="xs" tone="subtle">{(n.families ?? []).join(", ") || `${n.address_count} alamat`}</Text>
          </Row>
        ))}
      </View>
    </Panel>
  );
}

function RiskPanel({ counts, total }: { counts: Partial<Record<RiskLevel, number>>; total: number }) {
  const t = useTheme();
  const color: Record<RiskLevel, string> = { low: t.success, medium: t.warning, high: t.danger, isolated: t.info };
  return (
    <Panel title="Risk distribution">
      {(["low", "medium", "high", "isolated"] as RiskLevel[]).map((level) => {
        const count = counts[level] ?? 0;
        return (
          <View key={level} style={{ gap: space(1.5) }}>
            <Row style={{ justifyContent: "space-between" }}>
              <Text size="sm" tone="muted" style={{ textTransform: "capitalize" }}>{level}</Text>
              <Text size="sm" tone="subtle">{count}</Text>
            </Row>
            <Bar value={total ? Math.max(3, (count / total) * 100) : 0} color={color[level]} />
          </View>
        );
      })}
    </Panel>
  );
}

export default function OverviewScreen() {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const { instanceId } = useSession();
  const { pending } = useApprovals();
  const dash = useResource(() => dashboardApi.snapshot(), [instanceId], { intervalMs: 5000 });
  const recent = useResource(async () => (await logsApi.page({ page: 1, pageSize: 6 })).logs.slice(0, 6), [instanceId], { intervalMs: 10000 });
  const projects = useResource(async () => (await projectsApi.list()).sort((a, b) => (b.lastActiveAt ?? b.updatedAt).localeCompare(a.lastActiveAt ?? a.updatedAt)).slice(0, 4), [instanceId]);
  const [history, setHistory] = useState<Sample[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const system: SystemTelemetry = dash.data?.host?.system ?? {};
  const service = dash.data?.host?.service ?? {};
  const memUsed = gib(system.memory?.used_bytes);
  const memTotal = gib(system.memory?.total_bytes);
  const gpu = system.gpu?.devices?.[0];

  useEffect(() => { setHistory([]); }, [instanceId]);
  useEffect(() => {
    if (!dash.data) return;
    const s = dash.data.host?.system ?? {};
    const used = gib(s.memory?.used_bytes), total = gib(s.memory?.total_bytes);
    const g = s.gpu?.devices?.[0];
    const sample: Sample = {
      cpu: s.cpu?.usage_percent == null ? null : Math.max(0, Math.min(100, s.cpu.usage_percent)),
      mem: used == null || !total ? null : (used / total) * 100,
      gpu: g?.utilization_gpu_percent == null ? null : Math.max(0, Math.min(100, g.utilization_gpu_percent)),
    };
    setHistory((h) => [...h.slice(-59), sample]);
  }, [dash.data]);
  const series = useMemo(() => ({ cpu: history.map((h) => h.cpu), mem: history.map((h) => h.mem), gpu: history.map((h) => h.gpu) }), [history]);
  const last = (k: keyof Sample) => history.at(-1)?.[k] ?? null;

  const refresh = () => {
    setRefreshing(true);
    void Promise.all([dash.refresh(), recent.refresh(), projects.refresh()]).finally(() => setRefreshing(false));
  };

  const connected = !!dash.data && !dash.error;
  const stats = [
    <Stat key="calls" label="Panggilan hari ini" value={dash.data ? nf.format(dash.data.toolCallsToday ?? 0) : "—"} onPress={() => router.push("/logs")} />,
    <Stat key="approvals" label="Menunggu approval" value={String(pending.length)} onPress={() => router.push("/approvals")} />,
    <Stat key="tools" label="Tool terdaftar" value={dash.data ? String(dash.data.toolCount ?? 0) : "—"} onPress={() => router.push("/tools")} />,
    <Stat key="cpu" label="CPU" value={last("cpu") == null ? "—" : last("cpu")!.toFixed(0) + "%"} />,
    <Stat key="ram" label="RAM" value={memUsed == null ? "—" : `${memUsed.toFixed(1)} / ${memTotal?.toFixed(0)} GiB`} />,
    <Stat key="gpu" label="GPU" value={last("gpu") == null ? "—" : last("gpu")!.toFixed(0) + "%"} />,
  ];

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.fgSubtle} />}>
      {/* host */}
      <View style={{ gap: space(1.5), marginBottom: space(1) }}>
        {dash.loading && !dash.data ? <Skeleton width="45%" height={22} /> : <Text size="xl" weight="700" numberOfLines={1}>{system.os?.hostname ?? "Toolsmith server"}</Text>}
        <Row style={{ gap: space(2), flexWrap: "wrap" }}>
          <Row style={{ gap: 6 }}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: connected ? t.success : t.fgFaint }} /><Text size="sm" tone="subtle">{connected ? "Terhubung" : "Tidak terhubung"}</Text></Row>
          <Text size="sm" tone="faint">·</Text>
          <Text size="sm" tone="subtle">{system.os?.pretty_name ?? system.os?.platform ?? "Host"}</Text>
          {system.uptime_seconds ? <><Text size="sm" tone="faint">·</Text><Text size="sm" tone="subtle">nyala {uptimeLabel(system.uptime_seconds)}</Text></> : null}
        </Row>
      </View>
      {dash.error ? <Notice text={dash.error} /> : null}

      {/* needs attention first */}
      {pending.length ? (
        <View style={{ borderRadius: radius.lg, borderWidth: 1, borderColor: t.warningTint, backgroundColor: t.warningTint, overflow: "hidden" }}>
          <Row style={{ justifyContent: "space-between", paddingHorizontal: space(4), paddingVertical: space(3), borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.warningTint }}>
            <Row style={{ gap: space(2), flexShrink: 1 }}>
              <ShieldCheck size={17} color={t.warning} />
              <Text weight="600" tone="warning" numberOfLines={1} style={{ flexShrink: 1 }}>{pending.length} permintaan menunggu persetujuan</Text>
            </Row>
            <Pressable hitSlop={8} onPress={() => router.push("/approvals")}><Row style={{ gap: 3 }}><Text size="sm" tone="subtle">Semua</Text><ArrowRight size={14} color={t.fgSubtle} /></Row></Pressable>
          </Row>
          <View style={{ paddingHorizontal: space(4), backgroundColor: t.surfaceRaised }}>
            {pending.slice(0, 3).map((a, i) => <PendingRow key={a.id} approval={a} first={i === 0} onOpen={() => router.push("/approvals")} />)}
          </View>
        </View>
      ) : null}

      {/* key numbers */}
      <CellGrid columns={wide ? 6 : 2} cells={stats} />

      <View style={{ flexDirection: wide ? "row" : "column", gap: space(4), alignItems: "flex-start" }}>
        {/* recent activity */}
        <View style={{ flex: wide ? 1.35 : undefined, alignSelf: "stretch", gap: space(3) }}>
          <SectionHead title="Aktivitas terakhir" link="Semua log" onPress={() => router.push("/logs")} />
          <Card style={{ paddingVertical: space(1), gap: 0 }}>
            {recent.data === null ? [1, 2, 3].map((n) => <Row key={n} style={{ paddingVertical: space(3) }}><Skeleton width="45%" height={12} /><View style={{ flex: 1 }} /><Skeleton width={56} height={16} radius={8} /></Row>) : null}
            {recent.data?.length === 0 ? <Text tone="subtle" style={{ textAlign: "center", paddingVertical: space(6) }}>Belum ada tool yang dipanggil agent.</Text> : null}
            {recent.data?.map((log, i) => (
              <Row key={log.id} style={{ paddingVertical: space(2.5), borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: t.line }}>
                <Text numberOfLines={1} style={{ flex: 1, fontFamily: "monospace" }}>{log.toolName}</Text>
                <Text size="xs" tone="faint">{timeAgo(log.timestamp)}</Text>
                <Badge label={log.status === "waiting_approval" ? "approval" : log.status} tone={logTone(log.status)} />
              </Row>
            ))}
          </Card>
        </View>

        {/* projects */}
        <View style={{ flex: wide ? 1 : undefined, alignSelf: "stretch", gap: space(3) }}>
          <SectionHead title="Proyek" link="Semua proyek" onPress={() => router.push("/projects")} />
          <Card style={{ paddingVertical: space(1), gap: 0 }}>
            {projects.data === null ? [1, 2].map((n) => <View key={n} style={{ paddingVertical: space(3) }}><Skeleton width="40%" height={12} /></View>) : null}
            {projects.data?.length === 0 ? (
              <View style={{ alignItems: "center", paddingVertical: space(6), gap: space(2) }}>
                <FolderGit2 size={18} color={t.fgFaint} />
                <Text size="sm" tone="subtle" style={{ textAlign: "center" }}>Proyek muncul saat agent memanggil project_context.</Text>
              </View>
            ) : null}
            {projects.data?.map((p, i) => (
              <Pressable key={p.id} onPress={() => router.push({ pathname: "/projects/[id]", params: { id: p.id } })} style={({ pressed }) => ({ paddingVertical: space(3), borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: t.line, opacity: pressed ? 0.6 : 1 })}>
                <Row>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text weight="500" numberOfLines={1}>{p.name}</Text>
                    <Text size="xs" tone="faint" numberOfLines={1} style={{ fontFamily: "monospace" }}>{p.root}</Text>
                  </View>
                  {p.openTodos ? <Badge label={`${p.openTodos} todo`} tone="info" /> : null}
                  {p.lastAgent ? <Text size="xs" tone="subtle">{p.lastAgent} · {timeAgo(p.lastActiveAt ?? p.updatedAt)}</Text> : null}
                </Row>
              </Pressable>
            ))}
          </Card>
        </View>
      </View>

      {/* host resources */}
      <SectionHead title="Resource host" />
      <CellGrid columns={wide ? 3 : 1} cells={[
        <Spark key="cpu" label="CPU" note={`${system.cpu?.logical_cores ?? "—"} core`} value={last("cpu")} points={series.cpu} color={t.info} />,
        <Spark key="mem" label="RAM" note={memTotal == null ? "—" : memTotal.toFixed(1) + " GiB"} value={last("mem")} points={series.mem} color={t.accent} />,
        <Spark key="gpu" label="GPU" note={gpu?.name ?? "Tidak ada"} value={last("gpu")} points={series.gpu} color={t.warning} />,
      ]} />

      {/* host detail */}
      <SectionHead title="Detail host" />
      <View style={{ flexDirection: wide ? "row" : "column", gap: space(3), alignItems: "stretch" }}>
        <View style={{ flex: wide ? 1 : undefined }}><SystemPanel system={system} transport={service.transport ? service.transport + (service.httpPort ? `:${service.httpPort}` : "") : undefined} /></View>
        <View style={{ flex: wide ? 1 : undefined }}><StoragePanel system={system} /></View>
      </View>
      <View style={{ flexDirection: wide ? "row" : "column", gap: space(3), alignItems: "flex-start" }}>
        <View style={{ flex: wide ? 1.4 : undefined, alignSelf: "stretch" }}><RuntimePanel system={system} /></View>
        <View style={{ flex: wide ? 1 : undefined, alignSelf: "stretch" }}><RiskPanel counts={dash.data?.toolRiskCounts ?? {}} total={dash.data?.toolCount ?? 0} /></View>
      </View>
    </Screen>
  );
}
