import { useMemo, useState } from "react";
import { Alert, RefreshControl } from "react-native";
import { MemoryBreakdown } from "../src/components/MemoryBreakdown";
import { useResource } from "../src/hooks/useResource";
import { attempt, bytes, timeAgo } from "../src/lib/format";
import { useSession } from "../src/session/SessionProvider";
import { processesApi, type ManagedProcess } from "../src/shared/api";
import { useTheme, fonts } from "../src/theme";
import { Badge, Button, Card, EmptyState, Notice, Row, Screen, Segmented, Text, SkeletonList } from "../src/ui";

const tone = (s: ManagedProcess["status"]) => (s === "running" ? "success" : s === "failed" ? "danger" : s === "stopping" ? "warning" : "default");

export default function ProcessesScreen() {
  const t = useTheme();
  const { instanceId } = useSession();
  const [filter, setFilter] = useState<"running" | "all">("running");
  const { data, error, loading, refreshing, refresh, reload } = useResource(() => processesApi.list(), [instanceId], { intervalMs: 5000, watch: { topic: "/api/processes", select: (raw) => (raw as { processes?: Awaited<ReturnType<typeof processesApi.list>> }).processes ?? [] } });
  const shown = useMemo(() => (data ?? []).filter((p) => filter === "all" || p.status === "running" || p.status === "stopping"), [data, filter]);

  const stop = (p: ManagedProcess) => Alert.alert("Hentikan proses?", `${p.label} (PID ${p.pid})`, [
    { text: "Batal", style: "cancel" },
    { text: "Hentikan", style: "destructive", onPress: () => void attempt(async () => { await processesApi.stop(p.id); await reload(); }) },
  ]);

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.fgSubtle} />}>
      <MemoryBreakdown />
      <Segmented value={filter} onChange={setFilter} options={[{ value: "running", label: "Berjalan" }, { value: "all", label: "Semua" }]} />
      {error ? <Notice text={error} /> : null}
      {loading && !data ? <SkeletonList /> : null}
      {data && shown.length === 0 ? <EmptyState title="Tidak ada proses" body="Proses yang dijalankan Toolsmith (bash, terminal, tunnel) muncul di sini." /> : null}
      {shown.map((p) => (
        <Card key={p.id}>
          <Row style={{ justifyContent: "space-between" }}>
            <Text weight="600" numberOfLines={2} style={{ flexShrink: 1, fontFamily: fonts.mono }}>{p.label}</Text>
            <Badge label={p.status} tone={tone(p.status)} />
          </Row>
          <Text size="xs" tone="subtle">
            PID {p.pid} · {p.source} · {p.kind} · mulai {timeAgo(p.startedAt)}
            {p.cpuPercent !== undefined ? ` · CPU ${p.cpuPercent.toFixed(1)}%` : ""}
            {p.memoryRssBytes !== undefined ? ` · RAM ${bytes(p.memoryRssBytes)}` : ""}
            {p.exitCode !== undefined ? ` · exit ${p.exitCode}` : ""}
          </Text>
          {p.cwd ? <Text size="xs" tone="faint" numberOfLines={1}>{p.cwd}</Text> : null}
          {p.stoppable && p.status === "running" ? <Button title="Hentikan" variant="danger" onPress={() => stop(p)} /> : null}
        </Card>
      ))}
    </Screen>
  );
}
