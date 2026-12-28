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
import { useConsoleMode } from "../../src/session/ConsoleMode";
import ResourcesScreen from "../server/resources";
import { timeAgo } from "../../src/lib/format";
import { useSession } from "../../src/session/SessionProvider";
import { dashboardApi, logsApi, projectsApi } from "../../src/shared/api";
import type { RiskLevel, SystemTelemetry } from "../../src/shared/types";
import { radius, space, useTheme, fonts } from "../../src/theme";
import { Badge, Card, Notice, Row, Screen, Skeleton, Text } from "../../src/ui";
import { uptimeLabel, gib, nf, logTone, Sample, SectionHead, CellGrid, Stat, Spark, Panel, KV, Bar, SystemPanel, StoragePanel, RuntimePanel } from "../../src/components/HostPanels";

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

/** Server Mode turns the first tab into the server's home: resources and shortcuts. */
export default function OverviewTab() {
  const { isServer } = useConsoleMode();
  return isServer ? <ResourcesScreen home /> : <OverviewScreen />;
}

function OverviewScreen() {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const { instanceId } = useSession();
  const { pending } = useApprovals();
  const dash = useResource(() => dashboardApi.snapshot(), [instanceId], { intervalMs: 5000, watch: { topic: "/api/dashboard", select: (raw) => raw as Awaited<ReturnType<typeof dashboardApi.snapshot>> } });
  const recent = useResource(async () => (await logsApi.page({ page: 1, pageSize: 6 })).logs.slice(0, 6), [instanceId], { intervalMs: 10000, watch: { topic: "/api/logs?page=1&pageSize=6&limit=6" } });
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
          {service.version ? <><Text size="sm" tone="faint">·</Text><Text size="sm" tone="subtle">Toolsmith MCP v{service.version}</Text></> : null}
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
                <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.mono }}>{log.toolName}</Text>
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
                    <Text size="xs" tone="faint" numberOfLines={1} style={{ fontFamily: fonts.mono }}>{p.root}</Text>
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
