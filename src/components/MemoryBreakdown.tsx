/**
 * Memory systemd charges to the Toolsmith service, split into runtime,
 * children, leftovers and cache, with a way to stop leftovers
 * (console features/processes/MemoryBreakdown.svelte).
 */
import { Square } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, AppState, View } from "react-native";
import { formatBytes } from "../lib/server";
import { useSession } from "../session/SessionProvider";
import { processesApi, type CgroupProcess, type MemoryBreakdown as Breakdown } from "../shared/api";
import { errorMessage } from "../shared/http";
import { fonts, radius, space, useTheme } from "../theme";
import { Button, Card, Notice, Row, Skeleton, Text } from "../ui";

export function MemoryBreakdown() {
  const t = useTheme();
  const { instanceId } = useSession();
  const [data, setData] = useState<Breakdown | null>(null);
  const [error, setError] = useState("");
  const [stopping, setStopping] = useState("");
  const asking = useRef(false);

  const load = useCallback(async () => {
    try { setData(await processesApi.memory()); setError(""); }
    catch (e) {
      // Runtimes from before the breakdown answer 404: show nothing, like a non-systemd host.
      if (e && typeof e === "object" && "status" in e && Number((e as { status: unknown }).status) === 404) setData({ supported: false, scopes: [] });
      else setError(errorMessage(e, "Rincian memori tidak bisa dimuat"));
    }
  }, []);
  useEffect(() => { setData(null); void load(); }, [instanceId, load]);
  useEffect(() => {
    const timer = setInterval(() => { if (AppState.currentState === "active" && !asking.current) void load(); }, 15000);
    return () => clearInterval(timer);
  }, [load]);

  if (data && !data.supported) return null;
  if (!data && !error) return <Card><Skeleton height={14} width="50%" /><Skeleton height={8} /><Skeleton height={12} width="70%" /></Card>;

  const totals = data?.totals;
  const leftovers = (data?.service?.processes ?? []).filter((p) => p.relation === "detached");
  const scopes = (data?.scopes ?? []).filter((s) => !s.processes.some((p) => p.managed));
  const segments = totals && totals.all > 0 ? [
    { key: "runtime", label: "Toolsmith", hint: "Proses runtime itu sendiri", bytes: totals.runtime, color: t.fg },
    { key: "attached", label: "Proses anak", hint: "Server MCP upstream dan perintah yang sedang berjalan", bytes: totals.attached, color: t.fgMuted },
    { key: "detached", label: "Proses lepas", hint: "Tertinggal setelah perintahnya selesai, misalnya daemon build", bytes: totals.detached, color: t.warning },
    { key: "cache", label: "Cache file", hint: "Bisa diambil kembali oleh sistem kapan saja", bytes: totals.cache, color: t.fgFaint },
    { key: "other", label: "Lainnya", hint: "Memori kernel dan halaman bersama", bytes: totals.other, color: t.line },
  ] : [];
  const pct = (b: number) => (totals && totals.all > 0 ? (b / totals.all) * 100 : 0);

  const stop = (target: { pid: number } | { scope: string }, key: string, body: string) => {
    asking.current = true;
    Alert.alert("Hentikan proses lepas?", body, [
      { text: "Batal", style: "cancel", onPress: () => { asking.current = false; } },
      { text: "Hentikan", style: "destructive", onPress: () => void (async () => {
        asking.current = false;
        setStopping(key);
        try { await processesApi.stopLeftover(target); await load(); }
        catch (e) { setError(errorMessage(e, "Proses tidak bisa dihentikan")); }
        finally { setStopping(""); }
      })() },
    ]);
  };
  const stopButton = (key: string, onPress: () => void) => (
    <Button title="Hentikan" size="sm" variant="danger" disabled={!!stopping} onPress={onPress}
      icon={stopping === key ? <ActivityIndicator size="small" color={t.danger} /> : <Square size={12} color={t.danger} />} />
  );
  const leftover = (p: CgroupProcess) => (
    <Row key={p.pid} style={{ alignItems: "flex-start", paddingTop: space(2.5), borderTopWidth: 0.5, borderTopColor: t.line }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text size="sm"><Text size="sm" weight="600">{p.name}</Text> <Text size="xs" tone="faint">PID {p.pid}</Text></Text>
        <Text size="xs" tone="subtle" numberOfLines={2} style={{ fontFamily: fonts.mono }}>{p.command}</Text>
        <Text size="xs" tone="muted">{formatBytes(p.memoryRssBytes)}{p.startedAt ? ` · mulai ${new Date(p.startedAt).toLocaleString("id-ID")}` : ""}</Text>
      </View>
      {stopButton(String(p.pid), () => stop({ pid: p.pid }, String(p.pid), `${p.name} (PID ${p.pid}) akan dihentikan dan memorinya, sekitar ${formatBytes(p.memoryRssBytes)}, dilepas. Proses yang sedang dipakai, misalnya build yang berjalan, ikut berhenti.`))}
    </Row>
  );

  return (
    <Card style={{ gap: space(3) }}>
      <View style={{ gap: 2 }}>
        <Text weight="600">Pemakaian memori</Text>
        <Text size="xs" tone="subtle">Yang dihitung systemd untuk service Toolsmith, dirinci per bagian.</Text>
      </View>
      {error ? <Notice text={error} /> : null}
      {totals ? (
        <>
          <Row style={{ justifyContent: "space-between", alignItems: "baseline" }}>
            <Text size="sm" tone="muted">Total di {data?.service?.unit ?? "toolsmith.service"}</Text>
            <Text size="lg" weight="600">{formatBytes(totals.all)}</Text>
          </Row>
          <View style={{ height: 8, borderRadius: radius.pill, overflow: "hidden", flexDirection: "row", backgroundColor: t.surface }}>
            {segments.filter((s) => s.bytes > 0).map((s) => <View key={s.key} style={{ width: `${pct(s.bytes)}%`, backgroundColor: s.color }} />)}
          </View>
          {segments.filter((s) => s.key !== "other" || s.bytes > 0).map((s) => (
            <Row key={s.key}>
              <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: s.color }} />
              <View style={{ flex: 1 }}>
                <Text size="sm">{s.label}</Text>
                <Text size="xs" tone="subtle" numberOfLines={1}>{s.hint}</Text>
              </View>
              <Text size="sm" tone="muted">{formatBytes(s.bytes)}</Text>
            </Row>
          ))}
        </>
      ) : null}
      {leftovers.length || scopes.length ? (
        <View style={{ gap: space(1) }}>
          <Text weight="600" size="sm">Proses lepas</Text>
          <Text size="xs" tone="subtle">Dimulai lewat Toolsmith lalu lepas dari perintahnya, jadi tidak muncul di daftar proses. Menghentikannya aman jika Anda tidak sedang memakainya.</Text>
          {leftovers.map(leftover)}
          {scopes.map((s) => (
            <Row key={s.unit} style={{ alignItems: "flex-start", paddingTop: space(2.5), borderTopWidth: 0.5, borderTopColor: t.line }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text size="sm" weight="600" numberOfLines={1}>{s.description ?? s.unit}</Text>
                <Text size="xs" tone="subtle" numberOfLines={1} style={{ fontFamily: fonts.mono }}>{s.processes.map((p) => p.name).join(", ") || s.unit}</Text>
                <Text size="xs" tone="muted">{formatBytes(s.totalBytes)}</Text>
              </View>
              {stopButton(s.unit, () => stop({ scope: s.unit }, s.unit, `Semua proses di "${s.description ?? s.unit}" akan dihentikan dan memorinya, sekitar ${formatBytes(s.totalBytes)}, dilepas.`))}
            </Row>
          ))}
        </View>
      ) : null}
    </Card>
  );
}
