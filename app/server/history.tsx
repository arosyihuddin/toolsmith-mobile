/** Server action history (console features/server/ActionHistory.svelte). */
import { History } from "lucide-react-native";
import { RefreshControl, View } from "react-native";
import { StatusDot } from "../../src/components/server/StatusDot";
import { useResource } from "../../src/hooks/useResource";
import { SERVER_UNSUPPORTED } from "../../src/lib/server";
import { useSession } from "../../src/session/SessionProvider";
import { serverApi } from "../../src/shared/server";
import { space, useTheme } from "../../src/theme";
import { Card, EmptyState, Notice, Row, Screen, SkeletonList, Text } from "../../src/ui";

const LABEL: Record<string, string> = { start: "Start", stop: "Stop", restart: "Restart", reload: "Reload", "compose-restart": "Restart project Compose", "nginx-test": "Tes config", "nginx-reload": "Reload nginx", "docker-prune": "Bersihkan" };
const duration = (ms: number) => (ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);

export default function ActionHistoryScreen() {
  const t = useTheme();
  const { instanceId } = useSession();
  const { data, error, loading, refreshing, refresh } = useResource(() => serverApi.actionHistory(), [instanceId]);
  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.fgSubtle} />}>
      <Text size="sm" tone="subtle">100 aksi terakhir di instance ini, termasuk yang gagal.</Text>
      {error ? <Notice text={/not found|404/i.test(error) ? SERVER_UNSUPPORTED : error} /> : null}
      {loading && !data ? <SkeletonList rows={5} /> : null}
      {data && data.length === 0 ? <EmptyState icon={<History size={28} color={t.fgFaint} />} title="Belum ada aksi" body="Aksi yang dijalankan dari detail service akan tercatat di sini." /> : null}
      {data?.length ? (
        <Card style={{ gap: 0 }}>
          {data.map((item, i) => (
            <Row key={item.id} style={{ alignItems: "flex-start", paddingVertical: space(2.5), borderTopWidth: i ? 0.5 : 0, borderTopColor: t.line }}>
              <View style={{ paddingTop: 6 }}><StatusDot tone={item.ok ? "success" : "danger"} /></View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text size="sm"><Text size="sm" weight="600">{LABEL[item.action] ?? item.action}</Text> {item.serviceName}</Text>
                <Text size="xs" style={{ color: item.ok ? t.fgSubtle : t.danger }}>{item.message}</Text>
                <Text size="xs" tone="faint">{new Date(item.at).toLocaleString("id-ID")} · {item.actor}, {duration(item.durationMs)}</Text>
              </View>
            </Row>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}
