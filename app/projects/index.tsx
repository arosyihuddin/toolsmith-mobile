import { Plus } from "lucide-react-native";
import { router, Stack } from "expo-router";
import { HeaderActions } from "../../src/ui/HeaderActions";
import { useState } from "react";
import { RefreshControl } from "react-native";
import { useLiveReload } from "../../src/hooks/useLiveReload";
import { useResource } from "../../src/hooks/useResource";
import { attempt, timeAgo } from "../../src/lib/format";
import { useSession } from "../../src/session/SessionProvider";
import { projectsApi } from "../../src/shared/api";
import { useTheme } from "../../src/theme";
import { Button, Card, EmptyState, Field, ListRow, Notice, Screen, SkeletonList } from "../../src/ui";
import { FormSheet } from "../../src/ui/FormSheet";

export default function ProjectsScreen() {
  const t = useTheme();
  const { instanceId } = useSession();
  const { data, error, loading, refreshing, refresh, reload } = useResource(() => projectsApi.list(), [instanceId]);
  // Live, like the console: agents change projects while this list is open.
  useLiveReload(["project.updated", "brain.updated"], reload, undefined, [instanceId]);
  const [root, setRoot] = useState("");
  const [name, setName] = useState("");
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);

  const close = () => { setAdding(false); setRoot(""); setName(""); };
  const create = () => void attempt(async () => {
    setBusy(true);
    try {
      const project = await projectsApi.create(root.trim(), name.trim() || undefined);
      close();
      await reload();
      router.push({ pathname: "/projects/[id]", params: { id: project.id } });
    } finally {
      setBusy(false);
    }
  });

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.fgSubtle} />}>
      <Stack.Screen options={{ headerRight: () => <HeaderActions actions={[{ icon: Plus, label: "Tambah proyek", onPress: () => setAdding(true) }]} /> }} />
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
      <FormSheet visible={adding} title="Proyek baru" onClose={close} confirmLabel="Buat" onConfirm={create} confirmDisabled={!root.trim()} busy={busy}>
          <Field label="Folder root" value={root} onChangeText={setRoot} placeholder="/path/ke/proyek" autoCapitalize="none" autoCorrect={false} autoFocus />
          <Field label="Nama" value={name} onChangeText={setName} placeholder="opsional, default nama folder" autoCapitalize="words" />
      </FormSheet>
    </Screen>
  );
}
