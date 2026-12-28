import { router } from "expo-router";
import { Monitor, MonitorPlay, Play, RotateCw, Square } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, RefreshControl, View } from "react-native";
import { useResource } from "../../src/hooks/useResource";
import { attempt } from "../../src/lib/format";
import { candidateAddresses, probeReach, type ReachKind, type ReachResult } from "../../src/lib/remoteReach";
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
  const { instanceId } = useSession();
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
      // Older runtimes do not list addresses: nothing to test.
      if (!candidates.length) { if (id === run.current) setReach({ state: "skipped" }); return; }
      const result = await probeReach(candidates, port);
      if (id === run.current) setReach({ state: "done", result });
    } catch {
      if (id === run.current) setReach({ state: "skipped" });
    }
  }, [port, instanceId]);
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
        ? { label: "Tidak terjangkau dari HP ini", tone: "warning" as const }
        : { label: "Siap dihubungkan", tone: "success" as const };

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.fgSubtle} />}>
      {error ? <Notice text={error} /> : null}
      {loading && !data ? (
        <Card style={{ alignItems: "center", paddingVertical: space(8), gap: space(3) }}>
          <Skeleton width={72} height={72} radius={22} />
          <Skeleton width="40%" height={18} />
          <Skeleton width="60%" height={12} />
        </Card>
      ) : null}
      {data ? (
        <>
          {!data.installed ? <Notice tone="warning" text="TailRemote belum terpasang di komputer runtime." /> : null}
          {data.error ? <Notice text={data.error} /> : null}
          {data.installed && data.supported === false ? (
            <Notice tone="warning" text={`TailRemote ${data.version || "versi tidak dikenal"} terlalu lama. Perbarui ke ${data.minVersion ?? "2.5.1"} atau lebih baru di komputer runtime.`} />
          ) : null}

          <Card style={{ alignItems: "center", paddingVertical: space(7), gap: space(3) }}>
            <View style={{ width: 84, height: 84, borderRadius: 26, backgroundColor: data.running ? t.accentTint : t.surfaceHover, alignItems: "center", justifyContent: "center" }}>
              <Monitor size={40} color={data.running ? t.accent : t.fgSubtle} strokeWidth={1.6} />
            </View>
            <View style={{ alignItems: "center", gap: space(1.5) }}>
              <Text size="xl" weight="700">{primary?.name ? primary.name.split(" ").slice(0, 3).join(" ") : "Komputer"}</Text>
              <Row style={{ gap: space(2) }}>
                <Badge dot label={badge.label} tone={badge.tone} />
                {primary?.detail ? <Text size="xs" tone="faint">{primary.detail}</Text> : null}
              </Row>
            </View>
            {via ? <Text size="xs" tone="faint">{`Lewat ${KIND_LABEL[via.kind]} · ${via.address}`}</Text> : null}
            {unreachable ? (
              <View style={{ alignSelf: "stretch", marginTop: space(2) }}>
                <Notice
                  tone="warning"
                  text="HP ini tidak bisa menjangkau komputer secara langsung, jadi video tidak akan tersambung. Aktifkan Tailscale di HP (atau sambungkan HP ke jaringan yang sama dengan komputer), lalu cek ulang."
                />
              </View>
            ) : null}
            <View style={{ alignSelf: "stretch", gap: space(2.5), marginTop: space(3) }}>
              {data.running && data.supported !== false ? (
                <Button
                  title="Lihat layar"
                  variant={unreachable ? "secondary" : "primary"}
                  icon={<MonitorPlay size={18} color={unreachable ? t.fg : t.accentFg} />}
                  onPress={() => router.push("/remote-viewer")}
                />
              ) : null}
              {data.running && (unreachable || reach.state === "checking") ? (
                <Button title="Cek ulang" variant="ghost" icon={<RotateCw size={15} color={t.fgMuted} />} loading={reach.state === "checking"} onPress={() => void check()} />
              ) : null}
              <Button
                title={data.running ? "Hentikan TailRemote" : "Jalankan TailRemote"}
                variant={data.running ? "ghost" : "primary"}
                icon={data.running ? <Square size={15} color={t.fgMuted} /> : <Play size={16} color={t.accentFg} />}
                loading={busy}
                disabled={!data.installed}
                onPress={toggle}
              />
            </View>
            {data.running ? <Text size="xs" tone="faint" style={{ textAlign: "center" }}>Halaman viewer dibuka lewat server Toolsmith, tapi videonya dikirim langsung dari komputer ke HP. Karena itu HP perlu satu jaringan dengan komputer, atau Tailscale aktif di HP.</Text> : null}
          </Card>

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
