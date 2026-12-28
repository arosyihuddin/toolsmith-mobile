import { router } from "expo-router";
import { ArrowDown, ArrowUp, File as FileIcon, Folder, Pin, Trash2, X } from "lucide-react-native";
import { Pressable, RefreshControl, View } from "react-native";
import { useResource } from "../src/hooks/useResource";
import { attempt, timeAgo } from "../src/lib/format";
import { useSession } from "../src/session/SessionProvider";
import { workspaceStateApi } from "../src/shared/api";
import { displayPath } from "../src/shared/workspace-path";
import { space, useTheme } from "../src/theme";
import { Button, Card, EmptyState, ListRow, Notice, Screen, SectionTitle, SkeletonList } from "../src/ui";

export default function FavoritesScreen() {
  const t = useTheme();
  const { instanceId } = useSession();
  const { data, error, refreshing, refresh, reload } = useResource(() => workspaceStateApi.state(), [instanceId]);
  const mutate = (action: () => Promise<unknown>) => void attempt(async () => { await action(); await reload(); });
  const openFolder = (path: string) => router.push({ pathname: "/files", params: { path } });
  const openFile = (path: string) => router.push({ pathname: "/editor", params: { path } });
  const pins = [...(data?.pins ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
  const move = (index: number, delta: number) => {
    const order = pins.map((p) => p.path);
    const [item] = order.splice(index, 1);
    order.splice(index + delta, 0, item);
    mutate(() => workspaceStateApi.reorderPins(order));
  };

  if (!data && !error) return <Screen><SkeletonList rows={3} /><SkeletonList rows={4} /></Screen>;

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.fgSubtle} />}>
      {error ? <Notice text={error} /> : null}

      <SectionTitle title="Disematkan" />
      {pins.length ? (
        <Card>
          {pins.map((p, i) => (
            <ListRow key={p.path} first={i === 0} icon={<Pin size={18} color={t.accent} />} title={p.name} subtitle={displayPath(p.path)} onPress={() => openFolder(p.path)}
              trailing={
                <View style={{ flexDirection: "row", gap: space(3) }}>
                  {i > 0 ? <Pressable hitSlop={8} onPress={() => move(i, -1)}><ArrowUp size={16} color={t.fgSubtle} /></Pressable> : null}
                  {i < pins.length - 1 ? <Pressable hitSlop={8} onPress={() => move(i, 1)}><ArrowDown size={16} color={t.fgSubtle} /></Pressable> : null}
                  <Pressable hitSlop={8} onPress={() => mutate(() => workspaceStateApi.removePin(p.path))}><X size={16} color={t.fgSubtle} /></Pressable>
                </View>
              } />
          ))}
        </Card>
      ) : <EmptyState title="Belum ada folder disematkan" body="Tekan lama folder di Files lalu pilih Sematkan." />}

      <SectionTitle title="Favorit" />
      {data?.favorites.length ? (
        <Card>
          {data.favorites.map((f, i) => (
            <ListRow key={f.path} first={i === 0} icon={f.type === "directory" ? <Folder size={18} color={t.accent} /> : <FileIcon size={18} color={t.fgSubtle} />} title={f.name} subtitle={displayPath(f.path)}
              onPress={() => (f.type === "directory" ? openFolder(f.path) : openFile(f.path))}
              trailing={<Pressable hitSlop={8} onPress={() => mutate(() => workspaceStateApi.removeFavorite(f.path))}><Trash2 size={16} color={t.fgSubtle} /></Pressable>} />
          ))}
        </Card>
      ) : <EmptyState title="Belum ada favorit" />}

      <SectionTitle title="Proyek terakhir dibuka" action={data?.recents.length ? <Button title="Bersihkan" variant="ghost" onPress={() => mutate(() => workspaceStateApi.clearRecents())} /> : undefined} />
      {data?.recents.length ? (
        <Card>
          {data.recents.map((r, i) => (
            <ListRow key={r.path} first={i === 0} icon={<Folder size={18} color={t.accent} />} title={r.name} subtitle={`${displayPath(r.path)} · ${timeAgo(r.openedAt)}`} onPress={() => router.navigate({ pathname: "/code", params: { root: r.path } })} />
          ))}
        </Card>
      ) : <EmptyState title="Belum ada proyek yang dibuka" body="Folder yang dibuka di Editor muncul di sini." />}
    </Screen>
  );
}
