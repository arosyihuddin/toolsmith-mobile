import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { useResource } from "../src/hooks/useResource";
import { attempt } from "../src/lib/format";
import { useSession } from "../src/session/SessionProvider";
import { profileApi } from "../src/shared/api";
import { space, useTheme } from "../src/theme";
import { Button, Card, Field, Loading, Notice, Row, Screen, Text } from "../src/ui";

const COLORS = ["#5E6AD2", "#2D9D6B", "#C58B0C", "#D93F3F", "#2F7FD1", "#BB87FC", "#4EA7FC", "#737373"];

export default function ProfileScreen() {
  const t = useTheme();
  const { instanceId } = useSession();
  const { data, error, setData } = useResource(() => profileApi.get(), [instanceId]);
  const [name, setName] = useState("");
  const [color, setColor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (data) { setName(data.displayName); setColor(data.avatarColor); } }, [data]);

  if (!data && !error) return <Loading />;
  const initials = (name || "?").split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  return (
    <Screen>
      {error ? <Notice text={error} /> : null}
      {data ? (
        <Card>
          <View style={{ alignItems: "center", gap: space(2) }}>
            <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: color ?? t.accent, alignItems: "center", justifyContent: "center" }}>
              <Text size="xl" weight="700" style={{ color: "#fff" }}>{initials}</Text>
            </View>
          </View>
          <Field label="Nama tampilan" value={name} onChangeText={setName} autoCapitalize="words" />
          <Text size="sm" tone="muted" weight="500">Warna avatar</Text>
          <Row style={{ flexWrap: "wrap" }}>
            {COLORS.map((c) => (
              <Pressable key={c} onPress={() => setColor(c)} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c, borderWidth: color === c ? 3 : 0, borderColor: t.fg }} />
            ))}
          </Row>
          <Button title="Simpan" variant="primary" loading={busy} disabled={!name.trim() || (name === data.displayName && color === data.avatarColor)}
            onPress={() => void attempt(async () => { setBusy(true); try { setData(await profileApi.update({ displayName: name.trim(), avatarColor: color })); } finally { setBusy(false); } })} />
        </Card>
      ) : null}
    </Screen>
  );
}
