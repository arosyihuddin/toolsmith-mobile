/**
 * Every process on the server with CPU and memory, and stop / force stop
 * (console features/server/ProcessTable.svelte, shown on Resources there).
 */
import { router } from "expo-router";
import { Cpu, Lock, Settings2, Square } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useWatch } from "../../src/hooks/useResource";
import { Alert, Pressable, RefreshControl, View } from "react-native";
import { formatBytes, formatUptime, serverError } from "../../src/lib/server";
import { useSession } from "../../src/session/SessionProvider";
import { errorMessage } from "../../src/shared/http";
import { serverApi, type ProcessList, type SystemProcess } from "../../src/shared/server";
import { fonts, space, useTheme } from "../../src/theme";
import { FormSheet } from "../../src/ui/FormSheet";
import { Button, Card, Field, Notice, Row, Screen, SearchField, Segmented, SkeletonList, Switch, Text } from "../../src/ui";

type SortKey = "cpu" | "memory";

export default function SystemProcessesScreen() {
  const t = useTheme();
  const { instanceId } = useSession();
  const [list, setList] = useState<ProcessList | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("cpu");
  const [showKernel, setShowKernel] = useState(false);
  const [limit, setLimit] = useState(60);
  const [actionsEnabled, setActionsEnabled] = useState(false);
  const [target, setTarget] = useState<SystemProcess | null>(null);
  const [signal, setSignal] = useState<"TERM" | "KILL">("TERM");
  const [typed, setTyped] = useState("");
  const [stopping, setStopping] = useState(false);
  const inFlight = useRef(false);
  const targetRef = useRef<SystemProcess | null>(null);
  targetRef.current = target;

  const load = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try { const l = await serverApi.processes(); setList(l); setError(l.supported ? "" : "Daftar proses hanya tersedia di server Linux"); }
    catch (e) { setError(serverError(e, "Daftar proses tidak bisa dimuat")); }
    finally { setLoading(false); setRefreshing(false); inFlight.current = false; }
  }, []);
  useEffect(() => {
    setList(null); setLoading(true); void load();
    serverApi.actionSettings().then((s) => setActionsEnabled(s.enabled)).catch(() => setActionsEnabled(false));
  }, [instanceId, load]);
  useWatch("/api/server/processes", (raw) => { const l = raw as NonNullable<typeof list>; setList(l); setError(l.supported ? "" : "Daftar proses hanya tersedia di server Linux"); setLoading(false); }, () => { if (!targetRef.current) void load(); }, 3000);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = (list?.processes ?? []).filter((p) => (showKernel || !p.kernel) && (!q || String(p.pid) === q || [p.name, p.command, p.user, p.unit, p.container].some((v) => v?.toLowerCase().includes(q))));
    const value = (p: SystemProcess) => (sort === "cpu" ? p.cpuPercent ?? -1 : p.memoryBytes);
    return rows.sort((a, b) => value(b) - value(a) || a.pid - b.pid);
  }, [list, query, showKernel, sort]);
  const visible = filtered.slice(0, limit);
  const userRows = (list?.processes ?? []).filter((p) => !p.kernel);
  const cpuTotal = userRows.reduce((s, p) => s + (p.cpuPercent ?? 0), 0);
  // Processes of other users (root, mostly) are signalled through sudo.
  const needsSudo = !!target && !!list && target.uid !== list.selfUid && !list.canSignalOthers;

  const ask = (p: SystemProcess) => { setTarget(p); setSignal("TERM"); setTyped(""); };
  const targetCanStop = !!target && !target.protectedReason && actionsEnabled;
  async function confirmStop() {
    if (!target) return;
    const item = target;
    setStopping(true);
    try {
      const { record, exited } = await serverApi.stopProcess({ pid: item.pid, startTicks: item.startTicks }, signal, item.critical ? typed.trim() : undefined);
      Alert.alert(record.ok ? (exited ? `${item.name} berhenti` : `Sinyal terkirim ke ${item.name}`) : `${item.name} tidak bisa dihentikan`, record.message);
      setTarget(null);
      await load();
    } catch (e) {
      Alert.alert("Penghentian ditolak", errorMessage(e, "Proses tidak bisa dihentikan"));
    } finally { setStopping(false); }
  }

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={t.fgSubtle} />}>
      <Text size="sm" tone="subtle">Semua proses di server ini, dengan pemakaian CPU dan memorinya.</Text>
      <SearchField value={query} onChangeText={setQuery} placeholder="Cari nama, perintah, user, PID atau service…" autoCapitalize="none" />
      <Segmented<SortKey> value={sort} onChange={setSort} options={[{ value: "cpu", label: "CPU" }, { value: "memory", label: "Memori" }]} />
      <Row style={{ justifyContent: "space-between" }}>
        <Text size="sm">Thread kernel</Text>
        <Switch value={showKernel} onValueChange={setShowKernel} />
      </Row>
      {error ? <Notice text={error} /> : null}
      {list && !actionsEnabled ? (
        <Card style={{ gap: space(2) }}>
          <Text size="xs" tone="subtle">Untuk menghentikan proses, izinkan aksi server untuk instance ini.</Text>
          <Button title="Buka pengaturan" size="sm" icon={<Settings2 size={14} color={t.accent} />} onPress={() => router.push("/server/settings")} />
        </Card>
      ) : null}
      {loading && !list ? <SkeletonList rows={8} /> : null}
      {list?.supported && visible.length ? (
        <Card style={{ gap: 0 }}>
          {visible.map((p, i) => {
            const canStop = !p.protectedReason && actionsEnabled;
            return (
              <Pressable key={p.pid} onPress={() => ask(p)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space(3), paddingVertical: space(2.5), borderTopWidth: i ? 0.5 : 0, borderTopColor: t.line, opacity: pressed ? 0.6 : 1 })}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text size="sm" weight="500" numberOfLines={1}>{p.name}{p.threads > 1 ? <Text size="xs" tone="faint">  {p.threads} thread</Text> : null}</Text>
                  <Text numberOfLines={1} style={{ fontFamily: fonts.mono, fontSize: 11, color: t.fgFaint }}>{p.command}</Text>
                  <Text size="xs" tone="subtle" numberOfLines={1}>
                    {[p.user, `PID ${p.pid}`, p.container ?? p.unit?.replace(/\.service$/, "")].filter(Boolean).join(" · ")}
                  </Text>
                </View>
                <View style={{ alignItems: "flex-end", gap: 2, minWidth: 64 }}>
                  <Text size="sm" style={{ color: (p.cpuPercent ?? 0) >= 50 ? t.warning : t.fgMuted, fontFamily: fonts.mono }}>{p.cpuPercent === undefined ? "" : p.cpuPercent.toFixed(1) + "%"}</Text>
                  <Text size="xs" tone="subtle" style={{ fontFamily: fonts.mono }}>{p.memoryBytes ? formatBytes(p.memoryBytes) : ""}</Text>
                </View>
                {canStop ? (
                  <Pressable hitSlop={6} onPress={() => ask(p)} accessibilityLabel={`Hentikan ${p.name}`}
                    style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 5, height: 28, paddingHorizontal: space(2.5), borderRadius: 14, backgroundColor: t.dangerTint, opacity: pressed ? 0.6 : 1 })}>
                    <Square size={10} color={t.danger} fill={t.danger} />
                    <Text size="xs" weight="600" style={{ color: t.danger }}>Hentikan</Text>
                  </Pressable>
                ) : p.protectedReason ? <Lock size={14} color={t.fgFaint} /> : null}
              </Pressable>
            );
          })}
        </Card>
      ) : null}
      {visible.length < filtered.length ? <Button title={`Tampilkan semua (${filtered.length})`} size="sm" onPress={() => setLimit(filtered.length)} /> : null}
      {list ? (
        <Row style={{ gap: space(4) }}>
          <Text size="xs" tone="subtle">{filtered.length} dari {userRows.length} proses</Text>
          <Row style={{ gap: 4 }}><Cpu size={12} color={t.fgSubtle} /><Text size="xs" tone="subtle">{cpuTotal.toFixed(0)}% dari {list.cpuCount} core</Text></Row>
        </Row>
      ) : null}

      <FormSheet visible={!!target} title={target ? (targetCanStop ? `Hentikan ${target.name}?` : target.name) : ""} onClose={() => { if (!stopping) setTarget(null); }}
        confirmLabel={signal === "KILL" ? "Paksa berhenti" : "Hentikan"} busy={stopping} onConfirm={() => void confirmStop()}
        confirmDisabled={!targetCanStop || needsSudo || (!!target?.critical && typed.trim() !== target?.name)}>
        {target ? (
          <>
            <View style={{ gap: space(1.5) }}>
              {[["PID", String(target.pid)], ["User", target.user], ["Memori", formatBytes(target.memoryBytes)], ...(target.startedAt ? [["Berjalan", formatUptime(target.startedAt)]] : []), ...(target.unit || target.container ? [["Service", target.container ? `Container ${target.container}` : target.unit!]] : [])].map(([k, v]) => (
                <Row key={k}><Text size="sm" tone="subtle" style={{ width: 84 }}>{k}</Text><Text size="sm" style={{ flex: 1 }}>{v}</Text></Row>
              ))}
              <Text size="sm" tone="subtle">Perintah</Text>
              <Text selectable style={{ fontFamily: fonts.mono, fontSize: 11, color: t.fgMuted }}>{target.command}</Text>
            </View>
            {target.protectedReason ? <Notice tone="info" text={target.protectedReason} /> : null}
            {!actionsEnabled ? (
              <>
                <Notice tone="info" text="Aksi server belum diizinkan untuk instance ini." />
                <Button title="Buka pengaturan" size="sm" onPress={() => { setTarget(null); router.push("/server/settings"); }} />
              </>
            ) : null}
            {targetCanStop ? <Segmented value={signal} onChange={setSignal} options={[{ value: "TERM", label: "Hentikan (SIGTERM)" }, { value: "KILL", label: "Paksa (SIGKILL)" }]} /> : null}
            {targetCanStop ? <Text size="xs" tone="subtle">{signal === "TERM" ? "Proses diminta berhenti dan sempat merapikan pekerjaannya. Sebagian program mengabaikan sinyal ini." : "Proses langsung dihentikan oleh kernel. Data yang belum tersimpan bisa hilang."}</Text> : null}
            {targetCanStop && (target.unit || target.container) ? <Notice tone="warning" text={`Proses ini bagian dari ${target.container ?? target.unit}. Kalau service-nya diatur untuk restart otomatis, proses bisa muncul lagi. Lebih aman stop lewat halaman Services.`} /> : null}
            {targetCanStop && needsSudo ? (
              <>
                <Notice tone="warning" text="Proses milik user lain butuh password sudo." />
                <Button title="Atur password sudo" size="sm" onPress={() => { setTarget(null); router.push({ pathname: "/tool/[name]", params: { name: "sudo_exec" } }); }} />
              </>
            ) : null}
            {targetCanStop && target.critical ? (
              <>
                <Text size="sm" tone="muted">Proses ini penting untuk server. Ketik {target.name} untuk melanjutkan.</Text>
                <Field label="Nama proses" value={typed} onChangeText={setTyped} autoCapitalize="none" autoCorrect={false} />
              </>
            ) : null}
          </>
        ) : null}
      </FormSheet>
    </Screen>
  );
}
