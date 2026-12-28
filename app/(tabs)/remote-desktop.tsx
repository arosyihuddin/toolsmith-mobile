import { router } from "expo-router";
import { Monitor, MonitorPlay, Network, Play, RotateCw, ShieldCheck, Square, TriangleAlert, Wifi } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Pressable, RefreshControl, View } from "react-native";
import { tr } from "../../src/i18n";
import { useResource } from "../../src/hooks/useResource";
import { attempt } from "../../src/lib/format";
import { candidateAddresses, kindOfAddress, probeReach, type ReachKind, type ReachResult } from "../../src/lib/remoteReach";
import { useSession } from "../../src/session/SessionProvider";
import { dashboardApi, remoteDesktopApi } from "../../src/shared/api";
import { radius, space, useTheme } from "../../src/theme";
import { Badge, Button, Card, IconTile, ListRow, Notice, Row, Screen, SectionTitle, Skeleton, Text } from "../../src/ui";

/**
 * Status and start/stop for TailRemote. "Lihat layar" opens the viewer through
 * the Toolsmith runtime (app/remote-viewer); runtimes older than Toolsmith MCP
 * 0.9.3 fall back to the tailnet address. The video itself goes straight
 * between the phone and the computer, so the screen first checks that the
 * phone can reach one of the computer's addresses (src/lib/remoteReach).
 */
const KIND_LABEL: Record<ReachKind, string> = { lan: "Wi-Fi/LAN", tailscale: "Tailscale", public: "IP publik" };

type Reach = { state: "idle" | "checking" } | { state: "done"; result: ReachResult } | { state: "skipped" };
function Detail({ label, value, first }: { label: string; value: string; first?: boolean }) {
  return <ListRow first={first} title={label} trailing={<Text size="sm" tone="subtle" numberOfLines={1} style={{ maxWidth: "60%", textAlign: "right" }}>{value}</Text>} />;
}

export default function RemoteDesktopScreen() {
  const t = useTheme();
  const { instanceId, instances } = useSession();
  const baseUrl = instances.find((i) => i.id === instanceId)?.baseUrl ?? "";
  const { data, error, loading, refreshing, refresh, setData } = useResource(() => remoteDesktopApi.status(), [instanceId], { intervalMs: 10000, watch: { topic: "/api/remote-desktop", select: (raw) => (raw as { remoteDesktop: Awaited<ReturnType<typeof remoteDesktopApi.status>> }).remoteDesktop } });
  const [busy, setBusy] = useState(false);
  const toggle = () => void attempt(async () => {
    setBusy(true);
    try { setData(data?.running ? await remoteDesktopApi.stop() : await remoteDesktopApi.start()); } finally { setBusy(false); }
  });
  const primary = data?.displays.find((d) => d.primary) ?? data?.displays[0];

  // Reachability of the computer from this phone, checked when the screen opens,
  // when the app comes back to the front, and on demand.
  const [reach, setReach] = useState<Reach>({ state: "idle" });
  const run = useRef(0);
  const port = data?.running && data.direct.enabled ? data.direct.port : null;
  const check = useCallback(async () => {
    if (!port) { setReach({ state: "skipped" }); return; }
    const id = ++run.current;
    setReach({ state: "checking" });
    try {
      const snap = await dashboardApi.snapshot();
      const candidates = candidateAddresses(snap.host?.system ?? {});
      // Older runtimes do not list addresses: try the address the app uses for the runtime, if it is an IP.
      const host = /^https?:\/\/(\d{1,3}(?:\.\d{1,3}){3})(?::\d+)?(?:\/|$)/.exec(baseUrl)?.[1];
      if (!candidates.length && host) candidates.push({ address: host, kind: kindOfAddress(host) });
      if (!candidates.length) { if (id === run.current) setReach({ state: "skipped" }); return; }
      const result = await probeReach(candidates, port);
      if (id === run.current) setReach({ state: "done", result });
    } catch {
      if (id === run.current) setReach({ state: "skipped" });
    }
  }, [port, instanceId, baseUrl]);
  useEffect(() => { void check(); }, [check]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") void check(); });
    return () => sub.remove();
  }, [check]);
  const unreachable = reach.state === "done" && reach.result.reachable.length === 0;
  const via = reach.state === "done" ? reach.result.reachable[0] : undefined;
  const badge = !data?.running
    ? { label: "TailRemote berhenti", tone: "default" as const }
    : reach.state === "checking" || reach.state === "idle"
      ? { label: "Mengecek jaringan…", tone: "default" as const }
      : unreachable
        ? { label: "Tidak terjangkau", tone: "warning" as const }
        : reach.state === "skipped"
          ? { label: "Berjalan", tone: "success" as const }
          : { label: "Siap dihubungkan", tone: "success" as const };

  const running = Boolean(data?.running);
  const canView = running && data?.supported !== false;
  const checking = reach.state === "checking" || reach.state === "idle";
  const route = !running
    ? null
    : checking
      ? { icon: <Network size={17} color={t.fgMuted} />, tone: "default" as const, title: "Mengecek jaringan…", body: "Mencoba alamat komputer dari HP ini." }
      : unreachable
        ? { icon: <TriangleAlert size={17} color={t.warning} />, tone: "warning" as const, title: "Tidak terjangkau dari HP ini", body: "Video tidak akan tersambung. Aktifkan Tailscale di HP, atau sambungkan HP ke jaringan yang sama dengan komputer." }
        : via
          ? { icon: via.kind === "tailscale" ? <ShieldCheck size={17} color={t.success} /> : <Wifi size={17} color={t.success} />, tone: "success" as const, title: `Lewat ${KIND_LABEL[via.kind]}`, body: via.address }
          : { icon: <Network size={17} color={t.fgMuted} />, tone: "default" as const, title: "Jalur belum dicek", body: "Runtime ini belum mengirim daftar alamat IP." };

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { refresh(); void check(); }} tintColor={t.fgSubtle} />}>
      {error ? <Notice text={error} /> : null}
      {loading && !data ? (
        <Card style={{ gap: space(4) }}>
          <Row style={{ gap: space(3.5) }}>
            <Skeleton width={56} height={56} radius={16} />
            <View style={{ flex: 1, gap: space(2) }}>
              <Skeleton width="45%" height={18} />
              <Skeleton width="30%" height={12} />
            </View>
          </Row>
          <Skeleton height={54} radius={radius.md} />
          <Skeleton height={50} radius={radius.lg} />
        </Card>
      ) : null}
      {data ? (
        <>
          {!data.installed ? <Notice tone="warning" text="TailRemote belum terpasang di komputer runtime." /> : null}
          {data.error ? <Notice text={data.error} /> : null}
          {data.installed && data.supported === false ? (
            <Notice tone="warning" text={`TailRemote ${data.version || "versi tidak dikenal"} terlalu lama. Perbarui ke ${data.minVersion ?? "2.5.1"} atau lebih baru di komputer runtime.`} />
          ) : null}

          <Card style={{ gap: space(4) }}>
            <Row style={{ gap: space(3.5), alignItems: "center" }}>
              <IconTile size={56} tone={running ? "accent" : "default"}>
                <Monitor size={28} color={running ? t.accent : t.fgSubtle} strokeWidth={1.7} />
              </IconTile>
              <View style={{ flex: 1, gap: space(1) }}>
                <Text size="lg" weight="700" numberOfLines={1}>{primary?.name ? primary.name.split(" ").slice(0, 3).join(" ") : "Komputer"}</Text>
                {primary?.detail ? <Text size="sm" tone="subtle" numberOfLines={1}>{primary.detail}</Text> : null}
              </View>
              <View style={{ alignSelf: "center" }}><Badge dot label={badge.label} tone={badge.tone} /></View>
            </Row>

            {route ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: space(3), padding: space(3), borderRadius: radius.md, backgroundColor: route.tone === "warning" ? t.warningTint : t.surfaceHover }}>
                <IconTile size={34} tone={route.tone}>{route.icon}</IconTile>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text size="sub" weight="600" style={route.tone === "warning" ? { color: t.warning } : undefined}>{route.title}</Text>
                  <Text size="xs" tone="subtle">{route.body}</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={tr("Cek ulang")}
                  hitSlop={10}
                  disabled={checking}
                  onPress={() => void check()}
                  style={({ pressed }) => ({ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: t.button, opacity: pressed ? 0.6 : 1 })}
                >
                  {checking ? <ActivityIndicator size="small" color={t.fgMuted} /> : <RotateCw size={16} color={t.accent} />}
                </Pressable>
              </View>
            ) : null}

            <Row style={{ gap: space(2.5), alignItems: "stretch" }}>
              {canView ? (
                <View style={{ flex: 1 }}>
                  <Button
                    title="Lihat layar"
                    variant={unreachable ? "secondary" : "primary"}
                    icon={<MonitorPlay size={18} color={unreachable ? t.accent : t.accentFg} />}
                    onPress={() => router.push("/remote-viewer")}
                  />
                </View>
              ) : null}
              <View style={canView ? undefined : { flex: 1 }}>
                <Button
                  title={running ? "Hentikan" : "Jalankan TailRemote"}
                  variant={running ? "danger" : "primary"}
                  icon={running ? <Square size={14} color={t.danger} fill={t.danger} /> : <Play size={16} color={t.accentFg} />}
                  loading={busy}
                  disabled={!data.installed}
                  onPress={toggle}
                />
              </View>
            </Row>
          </Card>

          {running ? (
            <Text size="xs" tone="faint" style={{ paddingHorizontal: space(4) }}>
              Halaman viewer dibuka lewat server Toolsmith, tapi videonya dikirim langsung dari komputer ke HP. Karena itu HP perlu satu jaringan dengan komputer, atau Tailscale aktif di HP.
            </Text>
          ) : null}

          {data.displays.length > 1 ? (
            <>
              <SectionTitle title="Layar" />
              <Card style={{ paddingVertical: space(2) }}>
                {data.displays.map((d, i) => (
                  <ListRow key={d.name} first={i === 0} icon={<IconTile><Monitor size={17} color={t.fgMuted} /></IconTile>} title={d.name} subtitle={d.detail} trailing={d.primary ? <Badge label="utama" /> : undefined} />
                ))}
              </Card>
            </>
          ) : null}

          <SectionTitle title="Detail" />
          <Card style={{ paddingVertical: space(2), borderRadius: radius.lg }}>
            <Detail first label="Versi" value={data.version || "–"} />
            <Detail label="Alamat" value={data.url || "–"} />
            <Detail label="Direct network" value={data.direct.enabled ? `aktif${data.direct.port ? " · port " + data.direct.port : ""}` : "nonaktif"} />
            <Detail label="Sesi" value={data.sessions || "–"} />
            <Detail label="Encoder" value={data.encoder || "–"} />
            <Detail label="Sistem" value={data.system || "–"} />
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
