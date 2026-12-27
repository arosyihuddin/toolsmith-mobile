import * as Clipboard from "expo-clipboard";
import { useState } from "react";
import { Linking, RefreshControl } from "react-native";
import { useResource } from "../src/hooks/useResource";
import { attempt, timeAgo } from "../src/lib/format";
import { useSession } from "../src/session/SessionProvider";
import { tunnelsApi, type TunnelInfo } from "../src/shared/api";
import { useTheme } from "../src/theme";
import { Badge, Button, Card, EmptyState, Field, Mono, Notice, Row, Screen, Text, SkeletonList } from "../src/ui";

const tone = (s: TunnelInfo["status"]) => (s === "active" ? "success" : s === "error" ? "danger" : s === "starting" || s === "stopping" ? "warning" : "default");

function TunnelCard({ tunnel, onChange }: { tunnel: TunnelInfo; onChange: () => void }) {
  const [showLogs, setShowLogs] = useState(false);
  return (
    <Card>
      <Row style={{ justifyContent: "space-between" }}>
        <Text weight="600" numberOfLines={1} style={{ flexShrink: 1 }}>{tunnel.targetUrl}</Text>
        <Badge label={tunnel.status} tone={tone(tunnel.status)} />
      </Row>
      <Text size="xs" tone="faint">{timeAgo(tunnel.createdAt)}</Text>
      {tunnel.publicUrl ? <Text size="sm" tone="accent" selectable onPress={() => void Linking.openURL(tunnel.publicUrl!)}>{tunnel.publicUrl}</Text> : null}
      {tunnel.error ? <Notice text={tunnel.error} /> : null}
      <Row style={{ flexWrap: "wrap" }}>
        {tunnel.publicUrl ? <Button title="Salin URL" onPress={() => void Clipboard.setStringAsync(tunnel.publicUrl!)} /> : null}
        <Button title={showLogs ? "Sembunyikan log" : "Log"} variant="ghost" onPress={() => setShowLogs((v) => !v)} />
        {tunnel.status === "active" || tunnel.status === "starting" ? (
          <Button title="Hentikan" variant="danger" onPress={() => void attempt(async () => { await tunnelsApi.stop(tunnel.id); onChange(); })} />
        ) : null}
      </Row>
      {showLogs ? <Mono text={tunnel.logs.join("\n") || "(kosong)"} maxLines={40} /> : null}
    </Card>
  );
}

export default function TunnelsScreen() {
  const t = useTheme();
  const { instanceId } = useSession();
  const status = useResource(() => tunnelsApi.status(), [instanceId]);
  const { data, error, loading, refreshing, refresh, reload } = useResource(() => tunnelsApi.list(), [instanceId], { intervalMs: 5000 });
  const [target, setTarget] = useState("http://localhost:3000");
  const [busy, setBusy] = useState(false);
  const available = status.data ? status.data.installed && status.data.available !== false : true;

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.fgSubtle} />}>
      {error ? <Notice text={error} /> : null}
      {status.data && !available ? <Notice tone="warning" text={status.data.reason ?? "cloudflared belum terpasang di runtime."} /> : null}
      <Card>
        <Text weight="600">Cloudflare Quick Tunnel</Text>
        {status.data?.version ? <Text size="xs" tone="faint">{status.data.version}</Text> : null}
        <Field label="Alamat lokal" value={target} onChangeText={setTarget} keyboardType="url" />
        <Button title="Buat tunnel" variant="primary" loading={busy} disabled={!available || !target.trim()} onPress={() => void attempt(async () => { setBusy(true); try { await tunnelsApi.start(target.trim()); await reload(); } finally { setBusy(false); } })} />
      </Card>
      {loading && !data ? <SkeletonList /> : null}
      {data && data.length === 0 ? <EmptyState title="Belum ada tunnel" /> : null}
      {data?.map((x) => <TunnelCard key={x.id} tunnel={x} onChange={() => void reload()} />)}
    </Screen>
  );
}
