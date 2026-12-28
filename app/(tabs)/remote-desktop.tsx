import { router } from "expo-router";
import { Monitor, MonitorPlay, Play, Square } from "lucide-react-native";
import { useState } from "react";
import { RefreshControl, View } from "react-native";
import { useResource } from "../../src/hooks/useResource";
import { attempt } from "../../src/lib/format";
import { useSession } from "../../src/session/SessionProvider";
import { remoteDesktopApi } from "../../src/shared/api";
import { radius, space, useTheme } from "../../src/theme";
import { Badge, Button, Card, IconTile, ListRow, Notice, Row, Screen, SectionTitle, Skeleton, Text } from "../../src/ui";

/**
 * Status and start/stop for TailRemote. "Lihat layar" opens the viewer through
 * the Toolsmith runtime (app/remote-viewer), so Tailscale on the phone is not
 * needed; runtimes older than Toolsmith MCP 0.9.3 fall back to the tailnet address.
 */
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
                <Badge dot label={data.running ? "Siap dihubungkan" : "TailRemote berhenti"} tone={data.running ? "success" : "default"} />
                {primary?.detail ? <Text size="xs" tone="faint">{primary.detail}</Text> : null}
              </Row>
            </View>
            <View style={{ alignSelf: "stretch", gap: space(2.5), marginTop: space(3) }}>
              {data.running && data.supported !== false ? (
                <Button title="Lihat layar" variant="primary" icon={<MonitorPlay size={18} color={t.accentFg} />} onPress={() => router.push("/remote-viewer")} />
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
            {data.running ? <Text size="xs" tone="faint" style={{ textAlign: "center" }}>Viewer dibuka lewat server Toolsmith, jadi Tailscale di HP tidak diperlukan.</Text> : null}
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
