/** Server resources: live charts, biggest services and host detail (console pages/ServerResources.svelte). */
import { router } from "expo-router";
import { Boxes, Cable, CalendarClock, ChevronRight, Cpu, HardDrive, ScrollText, ShieldHalf } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshControl, View } from "react-native";
import { Bar, CellGrid, gib, RuntimePanel, SectionHead, Spark, StoragePanel, SystemPanel, type Sample } from "../../src/components/HostPanels";
import { StatusDot } from "../../src/components/server/StatusDot";
import { useResource, useWatch } from "../../src/hooks/useResource";
import { formatBytes, sourceMeta, statusMeta } from "../../src/lib/server";
import { useSession } from "../../src/session/SessionProvider";
import { dashboardApi } from "../../src/shared/api";
import { serverApi, type ServerService } from "../../src/shared/server";
import type { SystemTelemetry } from "../../src/shared/types";
import { space, useTheme } from "../../src/theme";
import { Card, IconTile, ListRow, Notice, Row, Screen, Skeleton, Text } from "../../src/ui";

function TopList({ title, rows, value, bar }: { title: string; rows: ServerService[]; value: (s: ServerService) => string; bar: (s: ServerService) => number }) {
  const t = useTheme();
  return (
    <Card style={{ gap: space(2.5) }}>
      <View style={{ gap: 2 }}>
        <Text weight="600">{title}</Text>
        <Text size="xs" tone="subtle">Per service Docker, PM2 dan systemd.</Text>
      </View>
      {rows.length === 0 ? <Text size="sm" tone="subtle">Belum ada angka. CPU baru terlihat setelah dua kali pengukuran, sekitar lima detik.</Text> : rows.map((row) => {
        const Icon = sourceMeta[row.source].icon;
        return (
          <View key={row.id} style={{ gap: space(1.5) }}>
            <Row>
              <StatusDot tone={statusMeta[row.status].dot} />
              <Icon size={13} color={t.fgFaint} />
              <Text size="sm" numberOfLines={1} style={{ flex: 1 }}>{row.name}</Text>
              <Text size="sm" tone="muted">{value(row)}</Text>
            </Row>
            <Bar value={Math.max(2, bar(row))} color={t.accent} />
          </View>
        );
      })}
    </Card>
  );
}

/** `home`: shown as the Server Mode home tab, with shortcuts to the other server pages. */
export default function ResourcesScreen({ home = false }: { home?: boolean }) {
  const t = useTheme();
  const { instanceId } = useSession();
  const dash = useResource(() => dashboardApi.snapshot(), [instanceId], { intervalMs: 5000, watch: { topic: "/api/dashboard", select: (raw) => raw as Awaited<ReturnType<typeof dashboardApi.snapshot>> } });
  const [services, setServices] = useState<ServerService[]>([]);
  const [history, setHistory] = useState<Sample[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadServices = useCallback(async () => {
    try { setServices((await serverApi.overview()).services); } catch { /* the host panels still work */ }
  }, []);
  useEffect(() => { setServices([]); setHistory([]); void loadServices(); }, [instanceId, loadServices]);
  // Pushed by the runtime while this screen is open; polled only on older runtimes.
  useWatch("/api/server/overview", (raw) => setServices((raw as { services?: ServerService[] }).services ?? []), loadServices, 5000);

  const system: SystemTelemetry = dash.data?.host?.system ?? {};
  const service = dash.data?.host?.service ?? {};
  useEffect(() => {
    if (!dash.data) return;
    const s = dash.data.host?.system ?? {};
    const used = gib(s.memory?.used_bytes), total = gib(s.memory?.total_bytes);
    const g = s.gpu?.devices?.[0];
    setHistory((h) => [...h.slice(-59), {
      cpu: s.cpu?.usage_percent == null ? null : Math.max(0, Math.min(100, s.cpu.usage_percent)),
      mem: used == null || !total ? null : (used / total) * 100,
      gpu: g?.utilization_gpu_percent == null ? null : Math.max(0, Math.min(100, g.utilization_gpu_percent)),
    }]);
  }, [dash.data]);
  const last = (k: keyof Sample) => history.at(-1)?.[k] ?? null;

  // user@<uid> holds a whole login session: counting it would count its services twice.
  const leaves = useMemo(() => services.filter((s) => !(s.source === "systemd" && /^user@\d+$/.test(s.name))), [services]);
  const byMemory = leaves.filter((s) => s.memoryBytes).sort((a, b) => (b.memoryBytes ?? 0) - (a.memoryBytes ?? 0)).slice(0, 8);
  const byCpu = leaves.filter((s) => (s.cpuPercent ?? 0) > 0).sort((a, b) => (b.cpuPercent ?? 0) - (a.cpuPercent ?? 0)).slice(0, 8);
  const totalMemory = system.memory?.total_bytes ?? 0;
  const cores = Math.max(1, system.cpu?.logical_cores ?? 1);
  const memUsed = gib(system.memory?.used_bytes), memTotal = gib(system.memory?.total_bytes);

  const refresh = () => { setRefreshing(true); void Promise.all([dash.refresh(), loadServices()]).finally(() => setRefreshing(false)); };

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.fgSubtle} />}>
      {dash.error ? <Notice text={dash.error} /> : null}
      {home ? (
        <Card style={{ paddingVertical: space(2) }}>
          {([
            ["Services", `${services.length} service · ${services.filter((s) => s.status === "failed" || s.status === "restarting").length} bermasalah`, "/server/services", Boxes],
            ["Log server", "Log service dan file, live", "/server/logs", ScrollText],
            ["Port", "Port yang dibuka dan pemiliknya", "/server/ports", Cable],
            ["Disk", "Filesystem, Docker dan folder terbesar", "/server/disk", HardDrive],
            ["Jadwal", "Timer systemd dan cron", "/server/schedule", CalendarClock],
            ["Keamanan", "Firewall dan sertifikat SSL", "/server/security", ShieldHalf],
          ] as const).map(([title, subtitle, href, Icon], i) => (
            <ListRow key={href} first={i === 0} icon={<IconTile tone="info"><Icon size={18} color={t.info} /></IconTile>} title={title} subtitle={subtitle}
              onPress={() => router.push(href)} trailing={<ChevronRight size={17} color={t.fgFaint} />} />
          ))}
        </Card>
      ) : null}
      <Row style={{ justifyContent: "space-between" }}>
        <Text size="lg" weight="600">Resource server</Text>
        <Row style={{ gap: 6 }}><StatusDot tone={dash.data && !dash.error ? "success" : "muted"} /><Text size="xs" tone="subtle">{dash.data && !dash.error ? "Live" : "Tidak terhubung"}</Text></Row>
      </Row>
      {dash.loading && !dash.data ? <Skeleton height={180} /> : (
        <CellGrid columns={1} cells={[
          <Spark key="cpu" label="CPU" note={`${system.cpu?.logical_cores ?? "—"} core`} value={last("cpu")} points={history.map((h) => h.cpu)} color={t.accent} />,
          <Spark key="mem" label="RAM" note={memUsed == null ? "—" : `${memUsed.toFixed(1)} / ${memTotal?.toFixed(0)} GiB`} value={last("mem")} points={history.map((h) => h.mem)} color={t.success} />,
          ...(system.gpu?.devices?.length ? [<Spark key="gpu" label="GPU" note={system.gpu.devices[0].name ?? ""} value={last("gpu")} points={history.map((h) => h.gpu)} color={t.warning} />] : []),
        ]} />
      )}

      <Card style={{ paddingVertical: space(2) }}>
        <ListRow first icon={<IconTile tone="info"><Cpu size={18} color={t.info} /></IconTile>} title="Proses" subtitle="Semua proses di server, dengan CPU dan memori; hentikan yang macet"
          onPress={() => router.push("/server/processes")} trailing={<ChevronRight size={17} color={t.fgFaint} />} />
      </Card>
      <TopList title="Memori terbesar" rows={byMemory} value={(s) => formatBytes(s.memoryBytes)} bar={(s) => (totalMemory ? ((s.memoryBytes ?? 0) / totalMemory) * 100 : 0)} />
      <TopList title="CPU terbesar" rows={byCpu} value={(s) => (s.cpuPercent ?? 0).toFixed(1) + "%"} bar={(s) => Math.min(100, (s.cpuPercent ?? 0) / cores)} />

      <SectionHead title="Detail host" />
      {dash.data ? (
        <>
          <SystemPanel system={system} transport={service.transport ? service.transport + (service.httpPort ? `:${service.httpPort}` : "") : undefined} />
          <StoragePanel system={system} />
          <RuntimePanel system={system} />
        </>
      ) : <Skeleton height={140} />}
    </Screen>
  );
}
