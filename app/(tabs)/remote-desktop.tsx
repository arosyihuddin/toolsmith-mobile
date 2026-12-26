import { useState } from "react";
import { router } from "expo-router";
import { RefreshControl } from "react-native";
import { useResource } from "../../src/hooks/useResource";
import { attempt } from "../../src/lib/format";
import { useSession } from "../../src/session/SessionProvider";
import { remoteDesktopApi } from "../../src/shared/api";
import { useTheme } from "../../src/theme";
import { Badge, Button, Card, ListRow, Notice, Row, Screen, Text } from "../../src/ui";

/**
 * Status and start/stop for TailRemote. The web console embeds the viewer via
 * the runtime proxy, which needs the token on every request (a WebView cannot
 * do that), so the app shows TailRemote's own tailnet viewer (app/remote-viewer).
 */
export default function RemoteDesktopScreen() {
  const t = useTheme();
  const { instanceId } = useSession();
  const { data, error, refreshing, refresh, setData } = useResource(() => remoteDesktopApi.status(), [instanceId], { intervalMs: 10000 });
  const [busy, setBusy] = useState(false);
  const toggle = () => void attempt(async () => {
    setBusy(true);
    try { setData(data?.running ? await remoteDesktopApi.stop() : await remoteDesktopApi.start()); } finally { setBusy(false); }
  });

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.fgSubtle} />}>
      {error ? <Notice text={error} /> : null}
      {data ? (
        <>
          {!data.installed ? <Notice tone="warning" text="TailRemote belum terpasang di komputer runtime." /> : null}
          {data.error ? <Notice text={data.error} /> : null}
          <Card>
            <Row style={{ justifyContent: "space-between" }}>
              <Text weight="600">TailRemote{data.version ? " " + data.version : ""}</Text>
              <Badge label={data.running ? "berjalan" : "berhenti"} tone={data.running ? "success" : "default"} />
            </Row>
            {data.url ? <Text size="sm" tone="muted" selectable>{data.url}</Text> : null}
            <Text size="xs" tone="subtle">Direct network: {data.direct.enabled ? `aktif${data.direct.port ? " (port " + data.direct.port + ")" : ""}` : "nonaktif"}</Text>
            {data.sessions ? <Text size="xs" tone="subtle">Sesi: {data.sessions}</Text> : null}
            {data.encoder ? <Text size="xs" tone="subtle">Encoder: {data.encoder}</Text> : null}
            {data.system ? <Text size="xs" tone="subtle">Sistem: {data.system}</Text> : null}
            <Button title={data.running ? "Hentikan" : "Jalankan"} variant={data.running ? "danger" : "primary"} loading={busy} disabled={!data.installed} onPress={toggle} />
          </Card>
          {data.displays.length ? (
            <Card>
              <Text weight="600">Layar</Text>
              {data.displays.map((d, i) => <ListRow key={d.name} first={i === 0} title={d.name + (d.primary ? " (utama)" : "")} subtitle={d.detail} />)}
            </Card>
          ) : null}
          {data.running && data.url ? (
            <Card>
              <Text weight="600">Lihat layar</Text>
              <Text size="sm" tone="subtle">Tampilkan layar komputer di app lewat viewer TailRemote di tailnet. Tailscale di HP harus aktif.</Text>
              <Button title="Lihat layar" variant="primary" onPress={() => router.push("/remote-viewer")} />
            </Card>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}
