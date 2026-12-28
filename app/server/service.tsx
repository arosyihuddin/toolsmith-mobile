/** One service: status, actions, detail and recent log (console features/server/ServiceDetail.svelte). */
import { router, Stack, useLocalSearchParams } from "expo-router";
import { ExternalLink } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { RefreshControl, View } from "react-native";
import { KV } from "../../src/components/HostPanels";
import { ServiceActions } from "../../src/components/server/ServiceActions";
import { StatusDot } from "../../src/components/server/StatusDot";
import { formatBytes, formatPorts, formatUptime, levelColor, logSelection, serviceCache, sourceMeta, statusMeta, serverError } from "../../src/lib/server";
import { errorMessage } from "../../src/shared/http";
import { serverApi, type LogLine, type ServerService } from "../../src/shared/server";
import { fonts, space, useTheme } from "../../src/theme";
import { Badge, Button, Card, Loading, Notice, Row, Screen, Segmented, SkeletonList, SkeletonRows, Text } from "../../src/ui";

const LABELS: Record<string, string> = {
  containerId: "Container ID", image: "Image", command: "Perintah", workingDir: "Folder kerja", createdAt: "Dibuat", startedAt: "Mulai",
  finishedAt: "Terakhir berhenti", stoppedAt: "Berhenti", exitCode: "Exit code", exitStatus: "Exit status", error: "Error", restarts: "Restart",
  restartPolicy: "Kebijakan restart", unit: "Unit", scope: "Scope", type: "Tipe", user: "User", group: "Group", unitFile: "File unit",
  unitFileState: "Status enable", result: "Hasil", tasks: "Task", memoryPeakBytes: "Memori puncak", pmId: "PM2 ID", script: "Script",
  cwd: "Folder", interpreter: "Interpreter", mode: "Mode", instances: "Instance", version: "Versi aplikasi", nodeVersion: "Versi Node",
  autorestart: "Restart otomatis", watch: "Watch", unstableRestarts: "Restart tidak stabil", outLog: "Log stdout", errLog: "Log stderr",
  configPath: "Config", sites: "Jumlah site", accessLog: "Access log", errorLog: "Error log", root: "Root", file: "File config", line: "Baris", tty: "TTY",
};
const MONO = new Set(["command", "image", "script", "unitFile", "file", "configPath", "workingDir", "cwd", "outLog", "errLog", "accessLog", "errorLog", "containerId", "root"]);
const SKIP = new Set(["envKeys", "mounts", "networks", "health", "compose", "listen", "serverNames", "upstreams", "certificate", "errors", "key", "memory", "processes", "processCount"]);

const dateTime = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("id-ID"); };
function show(value: unknown, key: string): string {
  if (typeof value === "boolean") return value ? "Ya" : "Tidak";
  if (typeof value === "number" && key.endsWith("Bytes")) return formatBytes(value);
  if (typeof value === "string" && /At$/.test(key)) return dateTime(value);
  return String(value);
}

/** Full-width label and value, for long and monospace values. */
function Line({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <View style={{ gap: 2 }}>
      <Text size="xs" tone="faint">{label}</Text>
      <Text size="sm" selectable style={mono ? { fontFamily: fonts.mono, fontSize: 12 } : undefined}>{value}</Text>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <Card style={{ gap: space(2.5) }}><Text weight="600" size="sm">{title}</Text>{children}</Card>;
}

export default function ServiceScreen() {
  const t = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [service, setService] = useState<ServerService | undefined>(() => serviceCache.get(id));
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [detailError, setDetailError] = useState("");
  const [lines, setLines] = useState<LogLine[] | null>(null);
  const [logError, setLogError] = useState("");
  const [tab, setTab] = useState<"info" | "logs">("info");
  const [refreshing, setRefreshing] = useState(false);

  const loadService = useCallback(async () => {
    try {
      const { services } = await serverApi.overview(true);
      serviceCache.put(services);
      setService(services.find((s) => s.id === id) ?? serviceCache.get(id));
    } catch { /* keep what is shown */ }
  }, [id]);
  const loadDetail = useCallback(async () => {
    setDetailError("");
    try { setDetail((await serverApi.detail(id)).detail); } catch (e) { setDetailError(serverError(e, "Detail tidak bisa dimuat")); }
  }, [id]);
  const loadLogs = useCallback(async () => {
    setLines(null); setLogError("");
    try { setLines((await serverApi.logs(id, { lines: 200 })).lines); } catch (e) { setLogError(serverError(e, "Log tidak bisa dimuat")); setLines([]); }
  }, [id]);

  useEffect(() => { void loadService(); void loadDetail(); }, [loadService, loadDetail]);
  useEffect(() => { if (tab === "logs" && lines === null) void loadLogs(); }, [tab, lines, loadLogs]);

  if (!service) return <Loading />;
  const meta = statusMeta[service.status];
  const entries = detail ? Object.entries(detail).filter(([k, v]) => !SKIP.has(k) && v !== undefined && v !== null && v !== "") : [];
  const list = (k: string) => (Array.isArray(detail?.[k]) ? (detail![k] as unknown[]) : []);
  const obj = (k: string) => (detail?.[k] && typeof detail[k] === "object" && !Array.isArray(detail[k]) ? (detail[k] as Record<string, unknown>) : null);
  const memory = obj("memory");
  const procs = list("processes") as { pid: number; name: string; command: string; memoryRssBytes: number }[];
  const health = obj("health");
  const compose = obj("compose");
  const cert = obj("certificate");
  const left = typeof cert?.validTo === "string" ? Math.floor((new Date(cert.validTo).getTime() - Date.now()) / 86_400_000) : null;

  const refresh = () => { setRefreshing(true); void Promise.all([loadService(), loadDetail(), tab === "logs" ? loadLogs() : undefined]).finally(() => setRefreshing(false)); };

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.fgSubtle} />}>
      <Stack.Screen options={{ title: service.name }} />
      <View style={{ gap: 2 }}>
        <Text size="xs" tone="subtle">{[sourceMeta[service.source].label, service.group].filter(Boolean).join(", ")}</Text>
      </View>
      <Card style={{ gap: space(3) }}>
        <Row><StatusDot tone={meta.dot} /><Text weight="600">{meta.label}</Text><Text size="xs" tone="faint" numberOfLines={1} style={{ flexShrink: 1 }}>{service.state}</Text></Row>
        <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: space(3), columnGap: space(3) }}>
          <KV label="Uptime" value={service.startedAt ? formatUptime(service.startedAt) : "—"} />
          <KV label="CPU" value={service.cpuPercent === undefined ? "—" : service.cpuPercent.toFixed(1) + "%"} />
          <KV label="Memori" value={formatBytes(service.memoryBytes)} />
          <KV label="Port" value={formatPorts(service) || "—"} />
        </View>
      </Card>

      <ServiceActions service={service} onDone={() => { void loadService(); void loadDetail(); }} />

      <Segmented<"info" | "logs"> value={tab} onChange={setTab} options={[{ value: "info", label: "Info" }, ...(service.hasLogs ? [{ value: "logs" as const, label: "Log" }] : [])]} />
      {service.hasLogs ? <Button title="Buka di Log server" size="sm" variant="ghost" icon={<ExternalLink size={14} color={t.accent} />} onPress={() => { logSelection.open([service.id]); router.push("/server/logs"); }} /> : null}

      {tab === "info" ? (
        detailError ? <Notice text={detailError} /> : !detail ? <SkeletonList rows={4} /> : (
          <>
            <Card style={{ gap: space(3) }}>
              {entries.map(([k, v]) => <Line key={k} label={LABELS[k] ?? k} value={show(v, k)} mono={MONO.has(k)} />)}
            </Card>
            {memory ? (
              <Section title="Memori">
                <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: space(2), columnGap: space(3) }}>
                  <KV label="Total" value={formatBytes(Number(memory.totalBytes))} />
                  <KV label="Proses" value={formatBytes(Number(memory.processBytes))} />
                  <KV label="Cache file" value={formatBytes(Number(memory.cacheBytes))} />
                </View>
                <Text size="xs" tone="subtle">Total dari systemd ikut menghitung cache file, yang bisa diambil kembali oleh sistem kapan saja.</Text>
                {procs.map((p) => (
                  <Row key={p.pid} style={{ alignItems: "flex-start", paddingTop: space(2), borderTopWidth: 0.5, borderTopColor: t.line }}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text size="sm">{p.name} <Text size="xs" tone="faint">PID {p.pid}</Text></Text>
                      <Text size="xs" tone="subtle" numberOfLines={2} style={{ fontFamily: fonts.mono }}>{p.command}</Text>
                    </View>
                    <Text size="sm" tone="muted">{formatBytes(p.memoryRssBytes)}</Text>
                  </Row>
                ))}
                {Number(detail.processCount) > procs.length ? <Text size="xs" tone="faint">{Number(detail.processCount) - procs.length} proses lain tidak ditampilkan</Text> : null}
              </Section>
            ) : null}
            {health ? (
              <Section title="Healthcheck">
                <Text size="sm" style={{ color: health.status === "healthy" ? t.success : health.status === "unhealthy" ? t.danger : t.warning }}>
                  {String(health.status)}{Number(health.failingStreak) > 0 ? `, gagal ${health.failingStreak} kali berturut-turut` : ""}
                </Text>
                {health.last ? <Text size="xs" tone="subtle" style={{ fontFamily: fonts.mono }} numberOfLines={8}>{String(health.last)}</Text> : null}
              </Section>
            ) : null}
            {compose ? (
              <Section title="Docker Compose">
                <Line label="Project" value={String(compose.project)} mono />
                <Line label="Service" value={String(compose.service ?? "—")} mono />
                {compose.configFiles ? <Line label="File compose" value={String(compose.configFiles)} mono /> : null}
              </Section>
            ) : null}
            {list("serverNames").length || list("upstreams").length ? (
              <Section title="Routing">
                {list("serverNames").length ? <Line label="Domain" value={list("serverNames").join(", ")} mono /> : null}
                {list("listen").length ? <Line label="Listen" value={(list("listen") as { port: number; ssl: boolean }[]).map((l) => l.port + (l.ssl ? " ssl" : "")).join(", ")} mono /> : null}
                {(list("upstreams") as { location: string; target: string }[]).map((u, i) => (
                  <Row key={i} style={{ alignItems: "flex-start" }}>
                    <Text size="xs" tone="faint" style={{ width: "35%", fontFamily: fonts.mono }}>{u.location}</Text>
                    <Text size="xs" tone="muted" style={{ flex: 1, fontFamily: fonts.mono }}>{u.target}</Text>
                  </Row>
                ))}
              </Section>
            ) : null}
            {cert ? (
              <Section title="Sertifikat SSL">
                {cert.validTo ? (
                  <Text size="sm" style={{ color: left !== null && left < 0 ? t.danger : left !== null && left < 14 ? t.warning : t.fgMuted }}>
                    {left !== null && left < 0 ? "Sudah kedaluwarsa" : `Berlaku ${left} hari lagi`}, sampai {dateTime(String(cert.validTo))}
                  </Text>
                ) : <Text size="sm" tone="subtle">Tanggal kedaluwarsa tidak terbaca ({String(cert.error)}).</Text>}
                <Text size="xs" tone="faint" style={{ fontFamily: fonts.mono }} selectable>{String(cert.path)}</Text>
              </Section>
            ) : null}
            {list("mounts").length ? (
              <Section title="Mount">
                {(list("mounts") as { type: string; source: string; target: string; readOnly: boolean }[]).map((m, i) => (
                  <View key={i} style={{ gap: 2, paddingTop: i ? space(2) : 0, borderTopWidth: i ? 0.5 : 0, borderTopColor: t.line }}>
                    <Text size="xs" tone="muted" style={{ fontFamily: fonts.mono }}>{m.source}</Text>
                    <Text size="xs" tone="muted" style={{ fontFamily: fonts.mono }}>→ {m.target}</Text>
                    <Text size="xs" tone="faint">{m.type}{m.readOnly ? ", ro" : ""}</Text>
                  </View>
                ))}
              </Section>
            ) : null}
            {list("networks").length ? (
              <Section title="Network">
                <Text size="sm" style={{ fontFamily: fonts.mono, fontSize: 12 }}>{(list("networks") as { name: string; ip?: string }[]).map((n) => n.name + (n.ip ? ` (${n.ip})` : "")).join(", ")}</Text>
              </Section>
            ) : null}
            {list("envKeys").length ? (
              <Section title="Environment">
                <Text size="xs" tone="faint">Variabel environment, {list("envKeys").length}. Hanya nama yang ditampilkan.</Text>
                <Row style={{ flexWrap: "wrap", gap: space(1.5) }}>
                  {(list("envKeys") as string[]).map((k) => <Badge key={k} label={k} />)}
                </Row>
              </Section>
            ) : null}
            {list("errors").length ? <Notice tone="warning" text={list("errors").join("; ")} /> : null}
          </>
        )
      ) : logError ? <Notice text={logError} /> : lines === null ? <Card><SkeletonRows rows={10} /></Card> : lines.length === 0 ? (
        <Text tone="subtle">Service ini belum menulis log.</Text>
      ) : (
        <Card style={{ gap: 2 }}>
          {lines.map((l, i) => (
            <Row key={i} style={{ alignItems: "flex-start", gap: space(2) }}>
              <Text style={{ fontFamily: fonts.mono, fontSize: 11, color: t.fgFaint, width: 58 }}>{l.t ? new Date(l.t).toLocaleTimeString("id-ID", { hour12: false }) : ""}</Text>
              <Text selectable style={{ flex: 1, fontFamily: fonts.mono, fontSize: 11, lineHeight: 16, color: levelColor(l.level, t) }}>{l.text}</Text>
            </Row>
          ))}
        </Card>
      )}
    </Screen>
  );
}
