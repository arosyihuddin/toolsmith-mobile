/** Server Mode: services from Docker, PM2, Nginx and systemd (console pages/ServerServices.svelte). */
import { router, Stack } from "expo-router";
import { Boxes, History, Trash2 } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useWatch } from "../../src/hooks/useResource";
import { Pressable, RefreshControl, View } from "react-native";
import { DockerCleanup } from "../../src/components/server/DockerCleanup";
import { StatusDot } from "../../src/components/server/StatusDot";
import { formatBytes, formatPorts, formatUptime, isProblem, isStopped, secondary, serviceCache, serviceOrder, SOURCES, sourceMeta, statusMeta, serverError } from "../../src/lib/server";
import { useSession } from "../../src/session/SessionProvider";
import { errorMessage } from "../../src/shared/http";
import { serverApi, type ServerOverview, type ServerService, type ServiceSource } from "../../src/shared/server";
import { space, useTheme } from "../../src/theme";
import { Picker } from "../../src/ui/Picker";
import { HeaderActions } from "../../src/ui/HeaderActions";
import { Card, EmptyState, Notice, Row, Screen, SearchField, Segmented, SkeletonList, Switch, Text } from "../../src/ui";

type StatusFilter = "all" | "running" | "problem" | "stopped";

function ServiceRow({ s, first, now }: { s: ServerService; first: boolean; now: number }) {
  const t = useTheme();
  const meta = statusMeta[s.status];
  const facts = [s.startedAt ? formatUptime(s.startedAt, now) : "", s.cpuPercent === undefined ? "" : s.cpuPercent.toFixed(1) + "%", s.memoryBytes ? formatBytes(s.memoryBytes) : "", s.restarts ? `${s.restarts}× restart` : "", formatPorts(s)].filter(Boolean);
  return (
    <Pressable onPress={() => router.push({ pathname: "/server/service", params: { id: s.id } })}
      style={({ pressed }) => ({ paddingVertical: space(2.5), paddingHorizontal: space(1), gap: 3, borderTopWidth: first ? 0 : 0.5, borderTopColor: t.line, backgroundColor: pressed ? t.surfaceHover : "transparent" })}>
      <Row>
        <StatusDot tone={meta.dot} />
        <Text weight="500" numberOfLines={1} style={{ flexShrink: 1 }}>{s.name}</Text>
        <View style={{ flex: 1 }} />
        <Text size="xs" style={{ color: s.status === "failed" ? t.danger : s.status === "restarting" ? t.warning : t.fgSubtle }}>{meta.label}</Text>
      </Row>
      {secondary(s) ? <Text size="xs" tone="faint" numberOfLines={1}>{secondary(s)}</Text> : null}
      {facts.length ? <Text size="xs" tone="subtle" numberOfLines={1} style={{ fontVariant: ["tabular-nums"], color: (s.restarts ?? 0) > 5 ? t.warning : undefined }}>{facts.join(" · ")}</Text> : null}
    </Pressable>
  );
}

export default function ServicesScreen() {
  const t = useTheme();
  const { instanceId } = useSession();
  const [overview, setOverview] = useState<ServerOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [source, setSource] = useState<ServiceSource | "all">("all");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [allUnits, setAllUnits] = useState(false);
  const [cleanup, setCleanup] = useState(false);
  const [now, setNow] = useState(Date.now());
  const inFlight = useRef(false);

  const load = useCallback(async (force = false) => {
    if (inFlight.current && !force) return;
    inFlight.current = true;
    try {
      const next = await serverApi.overview(allUnits);
      setOverview(next); serviceCache.put(next.services); setError(""); setNow(Date.now());
    } catch (e) {
      setError(serverError(e, "Daftar service tidak bisa dimuat"));
    } finally {
      setLoading(false); setRefreshing(false); inFlight.current = false;
    }
  }, [allUnits]);

  useEffect(() => { setOverview(null); setLoading(true); void load(true); }, [instanceId, load]);
  // Pushed by the runtime while this screen is open; polled only on older runtimes.
  useWatch("/api/server/overview" + (allUnits ? "?all=1" : ""), (raw) => { const next = raw as NonNullable<typeof overview>; setOverview(next); serviceCache.put(next.services); setError(""); setNow(Date.now()); setLoading(false); }, load, 5000);

  const services = overview?.services ?? [];
  const count = (test: (s: ServerService) => boolean) => services.filter(test).length;
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return services
      .filter((s) => source === "all" || s.source === source)
      .filter((s) => status === "all" || (status === "running" ? s.status === "running" : status === "problem" ? isProblem(s) : isStopped(s)))
      .filter((s) => !q || [s.name, s.description, s.group, s.state, formatPorts(s)].some((v) => v?.toLowerCase().includes(q)))
      .sort(serviceOrder);
  }, [services, source, status, query]);
  const groups = SOURCES.map((src) => ({
    source: src,
    items: visible.filter((s) => s.source === src).sort((a, b) => (a.group ?? "\uffff").localeCompare(b.group ?? "\uffff") || serviceOrder(a, b)),
  })).filter((g) => g.items.length);
  const warnings = overview ? SOURCES.filter((s) => overview.sources[s].available && overview.sources[s].error).map((s) => `${sourceMeta[s].label}: ${overview.sources[s].error}`) : [];
  const missing = overview ? SOURCES.filter((s) => !overview.sources[s].available).map((s) => sourceMeta[s].label) : [];

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(true); }} tintColor={t.fgSubtle} />}>
      <Stack.Screen options={{
        headerRight: () => <HeaderActions actions={[
          { icon: Trash2, label: "Bersihkan Docker", hidden: !overview?.sources.docker.available, onPress: () => setCleanup(true) },
          { icon: History, label: "Riwayat aksi", onPress: () => router.push("/server/history") },
        ]} />,
      }} />
      <SearchField value={query} onChangeText={setQuery} placeholder="Cari nama, image atau port…" />
      <Segmented<StatusFilter> value={status} onChange={setStatus} options={[
        { value: "all", label: `Semua ${services.length}` },
        { value: "running", label: `Running ${count((s) => s.status === "running")}` },
        { value: "problem", label: `Bermasalah ${count(isProblem)}` },
        { value: "stopped", label: `Berhenti ${count(isStopped)}` },
      ]} />
      <Picker<ServiceSource | "all"> label="Sumber" value={source} onChange={setSource} options={[
        { value: "all", label: "Semua sumber" },
        ...SOURCES.map((src) => {
          const st = overview?.sources[src];
          return { value: src, label: `${sourceMeta[src].label} · ${st?.available ? `${st.count} service` : "tidak tersedia"}` };
        }),
      ]} />
      {error ? <Notice text={error} /> : null}
      {warnings.map((w) => <Notice key={w} tone="warning" text={w} />)}
      {loading && !overview ? <SkeletonList rows={8} /> : null}
      {overview && visible.length === 0 ? (
        <EmptyState icon={<Boxes size={28} color={t.fgFaint} />} title={services.length ? "Tidak ada service yang cocok" : "Belum ada service"}
          body={services.length ? "Ubah filter atau kata pencarian." : "Docker, PM2, Nginx dan systemd tidak menemukan apa pun di server ini."} />
      ) : null}
      {groups.map((g) => {
        const Icon = sourceMeta[g.source].icon;
        return (
          <Card key={g.source} style={{ gap: 0 }}>
            <Row style={{ paddingBottom: space(2) }}>
              <Icon size={14} color={t.fgSubtle} />
              <Text size="sm" weight="600">{sourceMeta[g.source].label}</Text>
              <View style={{ flex: 1 }} />
              <Text size="xs" tone="faint">{g.items.length}</Text>
            </Row>
            {g.items.map((s, i) => <ServiceRow key={s.id} s={s} first={i === 0} now={now} />)}
          </Card>
        );
      })}
      {overview ? (
        <View style={{ gap: space(3) }}>
          <Text size="xs" tone="subtle">{visible.length} dari {services.length} service{missing.length ? `. Tidak terpasang: ${missing.join(", ")}` : ""}</Text>
          {overview.sources.systemd.available ? (
            <Row style={{ justifyContent: "space-between" }}>
              <View style={{ flex: 1 }}>
                <Text size="sm">Semua unit systemd</Text>
                <Text size="xs" tone="subtle">Tampilkan juga unit yang tidak aktif dan unit sekali jalan yang sudah selesai</Text>
              </View>
              <Switch value={allUnits} onValueChange={setAllUnits} />
            </Row>
          ) : null}
        </View>
      ) : null}
      <DockerCleanup visible={cleanup} onClose={() => setCleanup(false)} onDone={() => void load(true)} />
    </Screen>
  );
}
