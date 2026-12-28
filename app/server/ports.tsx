/** Listening ports and their owners (console pages/ServerPorts.svelte). */
import { Cable, TriangleAlert } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useWatch } from "../../src/hooks/useResource";
import { RefreshControl, View } from "react-native";
import { serverError } from "../../src/lib/server";
import { useSession } from "../../src/session/SessionProvider";
import { errorMessage } from "../../src/shared/http";
import { serverApi, type ListeningPort, type PortsResult } from "../../src/shared/server";
import { fonts, space, useTheme } from "../../src/theme";
import { Card, EmptyState, Notice, Row, Screen, SearchField, Segmented, SkeletonList, Text } from "../../src/ui";

const owner = (p: ListeningPort) => p.serviceName ?? p.process ?? "";

export default function PortsScreen() {
  const t = useTheme();
  const { instanceId } = useSession();
  const [result, setResult] = useState<PortsResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [exposure, setExposure] = useState<"all" | "public" | "local">("all");
  const [protocol, setProtocol] = useState<"tcp" | "udp" | "all">("tcp");

  const load = useCallback(async () => {
    try {
      const r = await serverApi.ports();
      setResult(r); setError(r.available ? "" : r.error ?? "Daftar port tidak tersedia di server ini");
    } catch (e) { setError(serverError(e, "Daftar port tidak bisa dimuat")); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);
  useEffect(() => { setResult(null); setLoading(true); void load(); }, [instanceId, load]);
  useWatch("/api/server/ports", (raw) => { const r = raw as NonNullable<typeof result>; setResult(r); setError(r.available ? "" : r.error ?? "Daftar port tidak tersedia di server ini"); setLoading(false); }, load, 10000);

  const conflicts = useMemo(() => new Set(result?.conflicts ?? []), [result]);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (result?.ports ?? [])
      .filter((p) => exposure === "all" || p.exposure === exposure)
      .filter((p) => protocol === "all" || p.protocol === protocol)
      .filter((p) => !q || String(p.port).includes(q) || [p.address, p.process, p.serviceName].some((v) => v?.toLowerCase().includes(q)));
  }, [result, query, exposure, protocol]);

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={t.fgSubtle} />}>
      <Text size="sm" tone="subtle">Port yang sedang dibuka di server ini dan service pemiliknya.</Text>
      <SearchField value={query} onChangeText={setQuery} placeholder="Cari port, proses atau service…" />
      <Segmented value={exposure} onChange={setExposure} options={[{ value: "all", label: "Semua" }, { value: "public", label: "Publik" }, { value: "local", label: "Lokal" }]} />
      <Segmented value={protocol} onChange={setProtocol} options={[{ value: "tcp", label: "TCP" }, { value: "udp", label: "UDP" }, { value: "all", label: "Semua" }]} />
      {error ? <Notice text={error} /> : null}
      {conflicts.size ? <Notice tone="warning" text={`Port ${[...conflicts].join(", ")} dibuka oleh lebih dari satu proses di alamat yang berbeda. Pastikan itu memang disengaja.`} /> : null}
      {loading && !result ? <SkeletonList rows={8} /> : null}
      {result && visible.length === 0 ? <EmptyState icon={<Cable size={28} color={t.fgFaint} />} title="Tidak ada port yang cocok" body="Ubah filter atau kata pencarian." /> : null}
      {visible.length ? (
        <Card style={{ gap: 0 }}>
          {visible.map((p, i) => (
            <Row key={p.protocol + p.address + p.port} style={{ alignItems: "flex-start", paddingVertical: space(2.5), borderTopWidth: i ? 0.5 : 0, borderTopColor: t.line }}>
              <View style={{ width: 72 }}>
                <Row style={{ gap: 4 }}>
                  <Text weight="600" style={{ fontFamily: fonts.mono }}>{p.port}</Text>
                  {conflicts.has(p.port) && p.protocol === "tcp" ? <TriangleAlert size={13} color={t.warning} /> : null}
                </Row>
                <Text size="xs" tone="subtle" style={{ textTransform: "uppercase" }}>{p.protocol}</Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                {owner(p) ? (
                  <Text size="sm" numberOfLines={1} style={{ color: p.service ? t.fg : t.fgMuted }}>
                    {owner(p)}{p.service && p.process && p.process !== p.serviceName ? <Text size="sm" tone="faint"> ({p.process})</Text> : null}
                  </Text>
                ) : <Text size="sm" tone="faint">Tidak diketahui</Text>}
                <Text size="xs" tone="subtle" numberOfLines={1} style={{ fontFamily: fonts.mono }}>{p.address}{p.pid ? ` · PID ${p.pid}` : ""}</Text>
              </View>
              <Text size="xs" style={{ color: p.exposure === "public" ? t.fgMuted : t.fgFaint }}>{p.exposure === "public" ? "Publik" : "Lokal"}</Text>
            </Row>
          ))}
        </Card>
      ) : null}
      {result ? <Text size="xs" tone="subtle">{visible.length} dari {result.ports.length} port</Text> : null}
      {result && visible.some((p) => !owner(p)) ? <Text size="xs" tone="faint">Proses milik user lain (biasanya root) tidak bisa dilihat tanpa sudo.</Text> : null}
    </Screen>
  );
}
