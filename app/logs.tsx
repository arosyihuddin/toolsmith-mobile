import { useMemo, useState } from "react";
import { Pressable, RefreshControl } from "react-native";
import { ConnectionHistory } from "../src/components/ConnectionHistory";
import { useResource } from "../src/hooks/useResource";
import { timeAgo } from "../src/lib/format";
import { useSession } from "../src/session/SessionProvider";
import { logsApi } from "../src/shared/api";
import type { ToolCallLog } from "../src/shared/types";
import { useTheme } from "../src/theme";
import { Badge, Card, EmptyState, Mono, Notice, Row, Screen, SearchField, Segmented, Text, SkeletonList } from "../src/ui";

type Filter = "all" | "error" | "approval";
type View = "calls" | "connections";

function pretty(raw: string | null): string {
  if (!raw) return "";
  try { return JSON.stringify(JSON.parse(raw), null, 2); } catch { return raw; }
}

function statusTone(status: string): "success" | "danger" | "warning" | "default" {
  if (/ok|success|completed/i.test(status)) return "success";
  if (/error|fail|denied|blocked/i.test(status)) return "danger";
  if (/pending|approval/i.test(status)) return "warning";
  return "default";
}

function LogItem({ log }: { log: ToolCallLog }) {
  const [open, setOpen] = useState(false);
  return (
    <Pressable onPress={() => setOpen((v) => !v)}>
      <Card>
        <Row style={{ justifyContent: "space-between" }}>
          <Text weight="600" numberOfLines={1} style={{ flexShrink: 1 }}>{log.toolName}</Text>
          <Badge label={log.status} tone={statusTone(log.status)} />
        </Row>
        <Text size="xs" tone="faint">
          {timeAgo(log.timestamp)}
          {log.durationMs !== null ? ` · ${log.durationMs} ms` : ""}
          {log.approval ? ` · approval: ${log.approval}` : ""}
        </Text>
        {open ? (
          <>
            {log.arguments ? <><Text size="xs" tone="subtle">Argumen</Text><Mono text={pretty(log.arguments)} /></> : null}
            {log.result ? <><Text size="xs" tone="subtle">Hasil</Text><Mono text={pretty(log.result)} maxLines={60} /></> : null}
            {log.error ? <><Text size="xs" tone="danger">Error</Text><Mono text={log.error} /></> : null}
            {log.sessionId ? <Text size="xs" tone="faint" selectable>session {log.sessionId}</Text> : null}
          </>
        ) : null}
      </Card>
    </Pressable>
  );
}

export default function LogsScreen() {
  const t = useTheme();
  const { instanceId } = useSession();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [view, setView] = useState<View>("calls");
  const [tick, setTick] = useState(0);
  const { data, error, loading, refreshing, refresh } = useResource(async (): Promise<ToolCallLog[] | null> => (view === "calls" ? logsApi.list(300) : null), [instanceId, view], { intervalMs: view === "calls" ? 10000 : undefined, watch: view === "calls" ? { topic: "/api/logs?limit=300" } : undefined });

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data ?? []).filter((l) => {
      if (filter === "error" && !(l.error || /error|fail/i.test(l.status))) return false;
      if (filter === "approval" && !l.approval) return false;
      return !q || l.toolName.toLowerCase().includes(q) || (l.arguments ?? "").toLowerCase().includes(q);
    });
  }, [data, query, filter]);

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => (view === "calls" ? refresh() : setTick((n) => n + 1))} tintColor={t.fgSubtle} />}>
      <Segmented<View> value={view} onChange={setView} options={[{ value: "calls", label: "Tool call" }, { value: "connections", label: "Koneksi" }]} />
      {view === "connections" ? <ConnectionHistory instanceId={instanceId} tick={tick} /> : <>
      <SearchField value={query} onChangeText={setQuery} placeholder="Cari tool atau argumen…" />
      <Segmented options={[{ value: "all", label: "Semua" }, { value: "error", label: "Error" }, { value: "approval", label: "Approval" }]} value={filter} onChange={setFilter} />
      {error ? <Notice text={error} /> : null}
      {loading && !data ? <SkeletonList /> : null}
      {data && shown.length === 0 ? <EmptyState title="Belum ada log" /> : null}
      {shown.map((log) => <LogItem key={log.id} log={log} />)}
      </>}
    </Screen>
  );
}
