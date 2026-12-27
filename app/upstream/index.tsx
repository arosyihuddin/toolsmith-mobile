import { router } from "expo-router";
import { Plus } from "lucide-react-native";
import { RefreshControl, Switch, View } from "react-native";
import { useResource } from "../../src/hooks/useResource";
import { attempt } from "../../src/lib/format";
import { useSession } from "../../src/session/SessionProvider";
import { upstreamApi } from "../../src/shared/api";
import { upstreamTone } from "../../src/lib/tools";
import { space, useTheme } from "../../src/theme";
import { Badge, Button, Card, EmptyState, ListRow, Notice, Screen, SkeletonList } from "../../src/ui";


export default function UpstreamScreen() {
  const t = useTheme();
  const { instanceId } = useSession();
  const { data, error, loading, refreshing, refresh, setData } = useResource(() => upstreamApi.list(), [instanceId], { intervalMs: 15000 });

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.fgSubtle} />}>
      {error ? <Notice text={error} /> : null}
      {loading && !data ? <SkeletonList /> : null}
      {data && data.length === 0 ? <EmptyState title="Belum ada upstream MCP" body="Hubungkan server MCP lain agar tool-nya tersedia lewat Toolsmith." /> : null}
      {data?.length ? (
        <Card>
          {data.map((s, i) => (
            <ListRow
              key={s.id}
              first={i === 0}
              title={s.name}
              subtitle={`${s.transport === "stdio" ? s.command ?? "stdio" : s.url ?? "http"} · ${s.toolCount} tool${s.lastError ? " · " + s.lastError : ""}`}
              onPress={() => router.push({ pathname: "/upstream/[id]", params: { id: s.id } })}
              trailing={
                <View style={{ flexDirection: "row", alignItems: "center", gap: space(2) }}>
                  <Badge label={s.status} tone={upstreamTone[s.status]} />
                  <Switch value={s.enabled} onValueChange={(v) => void attempt(async () => { const u = await upstreamApi.update(s.id, { enabled: v }); setData((l) => (l ?? []).map((x) => (x.id === u.id ? u : x))); })} />
                </View>
              }
            />
          ))}
        </Card>
      ) : null}
      <Button title="Tambah server" icon={<Plus size={18} color={t.fg} />} onPress={() => router.push("/upstream/form")} />
    </Screen>
  );
}
