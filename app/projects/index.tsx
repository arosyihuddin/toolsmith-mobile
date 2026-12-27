import { router } from "expo-router";
import { useState } from "react";
import { RefreshControl } from "react-native";
import { useResource } from "../../src/hooks/useResource";
import { attempt, timeAgo } from "../../src/lib/format";
import { useSession } from "../../src/session/SessionProvider";
import { projectsApi } from "../../src/shared/api";
import { useTheme } from "../../src/theme";
import { Button, Card, EmptyState, Field, ListRow, Notice, Screen, Text, SkeletonList } from "../../src/ui";

export default function ProjectsScreen() {
  const t = useTheme();
  const { instanceId } = useSession();
  const { data, error, loading, refreshing, refresh, reload } = useResource(() => projectsApi.list(), [instanceId]);
  const [root, setRoot] = useState("");
  const [name, setName] = useState("");
  const [adding, setAdding] = useState(false);

  const create = () => void attempt(async () => {
    const project = await projectsApi.create(root.trim(), name.trim() || undefined);
    setRoot(""); setName(""); setAdding(false);
    await reload();
    router.push({ pathname: "/projects/[id]", params: { id: project.id } });
  });

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.fgSubtle} />}>
      {error ? <Notice text={error} /> : null}
      {loading && !data ? <SkeletonList /> : null}
      {data && data.length === 0 ? <EmptyState title="Belum ada proyek" body="Proyek menyimpan konteks bersama (ringkasan, catatan handoff, todo) untuk semua agent." /> : null}
      {data?.length ? (
        <Card>
          {data.map((p, i) => (
            <ListRow
              key={p.id}
              first={i === 0}
              title={p.name}
              subtitle={`${p.root} · ${p.openTodos} todo · ${p.notes} catatan · aktif ${timeAgo(p.lastActiveAt)}${p.lastAgent ? " oleh " + p.lastAgent : ""}`}
              onPress={() => router.push({ pathname: "/projects/[id]", params: { id: p.id } })}
            />
          ))}
        </Card>
      ) : null}
      {adding ? (
        <Card>
          <Text weight="600">Proyek baru</Text>
          <Field label="Folder root" value={root} onChangeText={setRoot} placeholder="/home/era/Documents/Rosik/toolsmith" />
          <Field label="Nama" value={name} onChangeText={setName} placeholder="opsional, default nama folder" autoCapitalize="words" />
          <Button title="Buat proyek" variant="primary" onPress={create} disabled={!root.trim()} />
          <Button title="Batal" variant="ghost" onPress={() => setAdding(false)} />
        </Card>
      ) : (
        <Button title="Tambah proyek" onPress={() => setAdding(true)} />
      )}
    </Screen>
  );
}
