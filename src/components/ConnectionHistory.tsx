/** MCP client connection history (console features/logs/ConnectionHistory). */
import { ChevronLeft, ChevronRight, Plug } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { connectionsApi, type McpConnection } from "../shared/api";
import { useWatch } from "../hooks/useResource";
import { errorMessage } from "../shared/http";
import { space, useTheme } from "../theme";
import { Badge, Card, EmptyState, Notice, Row, SearchField, Segmented, SkeletonList, Text } from "../ui";

type Filter = "all" | "active";
const PAGE_SIZE = 50;

const fullTime = (v: string | null) => {
  if (!v) return "—";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? v : d.toLocaleString("id-ID");
};
const shortTime = (v: string | null) => {
  if (!v) return "—";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? v : d.toLocaleString("id-ID", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
};
function duration(row: McpConnection) {
  const start = Date.parse(row.connectedAt);
  const end = row.disconnectedAt ? Date.parse(row.disconnectedAt) : row.active ? Date.now() : Date.parse(row.lastActivityAt ?? row.connectedAt);
  if (!start || !end || end < start) return "—";
  const s = Math.round((end - start) / 1000);
  if (s < 60) return s + "s";
  const m = Math.floor(s / 60);
  if (m < 60) return m + "m " + (s % 60) + "s";
  const h = Math.floor(m / 60);
  if (h < 24) return h + "h " + (m % 60) + "m";
  return Math.floor(h / 24) + "d " + (h % 24) + "h";
}
function authLabel(row: McpConnection) {
  if (row.auth === "oauth") return row.oauthClientName ? "OAuth · " + row.oauthClientName : "OAuth";
  if (row.auth === "token") return "Token API";
  if (row.transport === "stdio") return "stdio";
  return "Lokal";
}
const reasons: Record<string, string> = {
  client_disconnect: "Ditutup client",
  idle_timeout: "Tidak aktif terlalu lama",
  oauth_session_replaced: "Diganti sesi baru",
  shutdown: "Server berhenti",
  server_restart: "Server dimulai ulang",
  stdio_closed: "stdio ditutup",
  closed: "Ditutup",
};
const reasonLabel = (r: string | null) => (r ? reasons[r] ?? r.replace(/_/g, " ") : "");

function Detail({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <Row style={{ alignItems: "flex-start" }}>
      <Text size="xs" tone="faint" style={{ width: 104 }}>{label}</Text>
      <Text size="xs" tone="subtle" selectable style={{ flex: 1, fontFamily: mono ? "monospace" : undefined }}>{value}</Text>
    </Row>
  );
}

function ConnectionItem({ row }: { row: McpConnection }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <Pressable onPress={() => setOpen((v) => !v)}>
      <Card>
        <Row>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: row.active ? t.success : t.fgFaint }} />
          <Text weight="600" numberOfLines={1} style={{ flexShrink: 1 }}>{row.clientName || "Client tidak dikenal"}</Text>
          {row.clientVersion ? <Text size="xs" tone="faint" style={{ fontFamily: "monospace" }}>v{row.clientVersion}</Text> : null}
          <View style={{ flex: 1 }} />
          {row.active ? <Badge label="Terhubung" tone="success" /> : null}
        </Row>
        <Text size="xs" tone="subtle" numberOfLines={1}>
          {[authLabel(row), row.remoteAddress, !row.active && row.closeReason ? reasonLabel(row.closeReason) : ""].filter(Boolean).join(" · ")}
        </Text>
        <Text size="xs" tone="faint">{shortTime(row.connectedAt)} · {duration(row)} · {row.toolCalls} panggilan</Text>
        {open ? (
          <View style={{ gap: space(1.5), paddingTop: space(2), borderTopWidth: 0.5, borderTopColor: t.line }}>
            <Detail label="Sesi" value={row.id} mono />
            <Detail label="Transport" value={row.transport + (row.protocolVersion ? " · protokol " + row.protocolVersion : "")} />
            <Detail label="Terhubung" value={fullTime(row.connectedAt)} />
            <Detail label="Aktivitas terakhir" value={fullTime(row.lastActivityAt)} />
            <Detail label="Terputus" value={row.disconnectedAt ? fullTime(row.disconnectedAt) + " · " + reasonLabel(row.closeReason) : row.active ? "Masih terhubung" : "—"} />
            <Detail label="Durasi" value={duration(row)} />
            {row.userAgent ? <Detail label="User agent" value={row.userAgent} /> : null}
            {row.origin ? <Detail label="Origin" value={row.origin} /> : null}
            {row.oauthClientId ? <Detail label="OAuth client" value={row.oauthClientId} mono /> : null}
          </View>
        ) : null}
      </Card>
    </Pressable>
  );
}

/** Renders inside the Logs screen; `tick` changes on pull-to-refresh. */
export function ConnectionHistory({ instanceId, tick }: { instanceId: string | null; tick: number }) {
  const t = useTheme();
  const [rows, setRows] = useState<McpConnection[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [activeCount, setActiveCount] = useState(0);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [unsupported, setUnsupported] = useState(false);
  const generation = useRef(0);

  useEffect(() => {
    const next = search.trim();
    const timer = setTimeout(() => { if (next !== query) { setQuery(next); setPage(1); } }, 250);
    return () => clearTimeout(timer);
  }, [search, query]);

  const load = useCallback(async (quiet = false) => {
    const current = ++generation.current;
    if (!quiet) setLoading(true);
    setError("");
    try {
      const result = await connectionsApi.page({ page, pageSize: PAGE_SIZE, active: filter === "active", query });
      if (current !== generation.current) return;
      setRows(result.connections);
      setTotal(result.total);
      setPages(result.pages);
      setActiveCount(result.active);
      setUnsupported(false);
      if (result.page !== page) setPage(result.page);
    } catch (cause) {
      if (current !== generation.current) return;
      if ((cause as { status?: number })?.status === 404) setUnsupported(true);
      else setError(errorMessage(cause, "Gagal memuat koneksi"));
    } finally {
      if (current === generation.current) setLoading(false);
    }
  }, [page, filter, query]);

  useEffect(() => { void load(); }, [load, instanceId, tick]);
  // Durations and the active state move on their own: the visible page is pushed.
  const pushed = useRef(false);
  useEffect(() => { pushed.current = false; }, [page, filter, query, instanceId]);
  useWatch(connectionsApi.path({ page, pageSize: PAGE_SIZE, active: filter === "active", query }), () => {
    // The first push is what load() just read.
    if (pushed.current) void load(true);
    pushed.current = true;
  }, () => load(true), 15000);

  if (unsupported) return <EmptyState icon={<Plug size={28} color={t.fgFaint} />} title="Belum tersedia di runtime ini" body="Perbarui Toolsmith ke v0.10 atau lebih baru untuk mencatat koneksi client MCP." />;

  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(total, (page - 1) * PAGE_SIZE + rows.length);
  const go = (next: number) => setPage(Math.min(Math.max(next, 1), pages));

  return (
    <>
      <SearchField value={search} onChangeText={setSearch} placeholder="Cari client, alamat, atau ID sesi…" />
      <Segmented<Filter> value={filter} onChange={(f) => { setFilter(f); setPage(1); }} options={[{ value: "all", label: "Semua koneksi" }, { value: "active", label: activeCount ? `Terhubung (${activeCount})` : "Terhubung sekarang" }]} />
      {error ? <Notice text={error} /> : null}
      {loading && !rows.length ? <SkeletonList /> : null}
      {!loading && !rows.length && !error ? (
        <EmptyState icon={<Plug size={28} color={t.fgFaint} />}
          title={query || filter !== "all" ? "Tidak ada koneksi yang cocok" : "Belum ada koneksi"}
          body={query || filter !== "all" ? "Coba pencarian atau filter lain." : "Client MCP yang terhubung ke server ini akan muncul di sini."} />
      ) : null}
      <View style={{ gap: space(3), opacity: loading && rows.length ? 0.6 : 1 }}>
        {rows.map((row) => <ConnectionItem key={row.id} row={row} />)}
      </View>
      {total ? (
        <Row style={{ justifyContent: "space-between" }}>
          <Text size="sm" tone="subtle">{from}–{to} dari {total}</Text>
          <Row>
            <Pressable hitSlop={10} disabled={page <= 1 || loading} onPress={() => go(page - 1)} style={{ opacity: page <= 1 ? 0.3 : 1 }}><ChevronLeft size={20} color={t.fg} /></Pressable>
            <Text size="sm" tone="subtle">{page} / {pages}</Text>
            <Pressable hitSlop={10} disabled={page >= pages || loading} onPress={() => go(page + 1)} style={{ opacity: page >= pages ? 0.3 : 1 }}><ChevronRight size={20} color={t.fg} /></Pressable>
          </Row>
        </Row>
      ) : null}
    </>
  );
}
