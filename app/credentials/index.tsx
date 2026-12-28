import { router, Stack } from "expo-router";
import { HeaderActions } from "../../src/ui/HeaderActions";
import { Plus } from "lucide-react-native";
import { useMemo, useState } from "react";
import { RefreshControl } from "react-native";
import { useResource } from "../../src/hooks/useResource";
import { timeAgo } from "../../src/lib/format";
import { useSession } from "../../src/session/SessionProvider";
import { credentialsApi } from "../../src/shared/api";
import { useTheme } from "../../src/theme";
import { Button, Card, EmptyState, ListRow, Notice, Screen, SearchField, SkeletonList } from "../../src/ui";

export default function CredentialsScreen() {
  const t = useTheme();
  const { instanceId } = useSession();
  const [query, setQuery] = useState("");
  const { data, error, loading, refreshing, refresh } = useResource(() => credentialsApi.list(), [instanceId]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.credentials ?? []).filter((c) => `${c.name} ${c.label} ${c.username} ${c.domains.join(" ")}`.toLowerCase().includes(q));
  }, [data, query]);

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.fgSubtle} />}>
      <Stack.Screen options={{ headerRight: () => <HeaderActions actions={[{ icon: Plus, label: "Tambah akun", disabled: data ? !data.encryptionConfigured : false, onPress: () => router.push("/credentials/form") }]} /> }} />
      {error ? <Notice text={error} /> : null}
      {data && !data.encryptionConfigured ? <Notice tone="warning" text="security.encryption_key belum diatur di runtime, jadi akun browser tidak bisa disimpan." /> : null}
      <SearchField value={query} onChangeText={setQuery} placeholder="Cari akun…" />
      {loading && !data ? <SkeletonList /> : null}
      {data && shown.length === 0 ? <EmptyState title="Belum ada akun browser" body="Akun yang disimpan bisa dipakai agent untuk login otomatis lewat Toolsmith Extension. Password tidak pernah dikirim ke agent." /> : null}
      {shown.length ? (
        <Card>
          {shown.map((c, i) => (
            <ListRow
              key={c.id}
              first={i === 0}
              title={c.label || c.name}
              subtitle={`${c.hideUsername ? "username disembunyikan" : c.username} · ${c.domains.join(", ")} · dipakai ${timeAgo(c.lastUsedAt)}`}
              onPress={() => router.push({ pathname: "/credentials/form", params: { id: c.id } })}
            />
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}
