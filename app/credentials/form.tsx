import { Trash2 } from "lucide-react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { HeaderActions } from "../../src/ui/HeaderActions";
import { useEffect, useState } from "react";
import { Alert, View } from "react-native";
import { lines } from "../../src/lib/format";
import { credentialsApi } from "../../src/shared/api";
import { errorMessage } from "../../src/shared/http";
import { Button, Card, CodeInput, Field, Loading, Notice, Row, Screen, Text, Switch } from "../../src/ui";

// Same slug rule as the console: "Toko Budi" -> "toko-budi".
const slug = (value: string) => value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);

export default function CredentialFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [loaded, setLoaded] = useState(!id);
  const [label, setLabel] = useState("");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [domains, setDomains] = useState("");
  const [hideUsername, setHideUsername] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    credentialsApi.list().then(({ credentials }) => {
      const c = credentials.find((x) => x.id === id);
      if (c) { setLabel(c.label); setName(c.name); setUsername(c.username); setDomains(c.domains.join("\n")); setHideUsername(c.hideUsername); }
      setLoaded(true);
    }).catch((e) => { setError(errorMessage(e, "Gagal memuat akun")); setLoaded(true); });
  }, [id]);

  const save = async () => {
    setBusy(true); setError(null);
    try {
      const input = { name: name.trim() || slug(label), label: label.trim(), username: username.trim(), domains: lines(domains).map((d) => d.toLowerCase()), hideUsername, ...(password ? { password } : {}) };
      if (id) await credentialsApi.update(id, input);
      else await credentialsApi.create(input);
      router.back();
    } catch (e) { setError(errorMessage(e, "Gagal menyimpan akun")); } finally { setBusy(false); }
  };

  const remove = () => Alert.alert("Hapus akun?", `${label || name} akan dihapus dari runtime.`, [
    { text: "Batal", style: "cancel" },
    { text: "Hapus", style: "destructive", onPress: () => void credentialsApi.remove(id!).then(() => router.back()).catch((e) => setError(errorMessage(e, "Gagal menghapus"))) },
  ]);

  if (!loaded) return <Loading />;
  return (
    <Screen>
      <Stack.Screen options={{ title: id ? "Ubah akun" : "Tambah akun", headerRight: id ? () => <HeaderActions actions={[{ icon: Trash2, label: "Hapus akun", tone: "danger", onPress: remove }]} /> : undefined }} />
      <Card>
        <Field label="Label" value={label} onChangeText={setLabel} autoCapitalize="words" placeholder="Nama akun" />
        <Field label="Nama (ID untuk agent)" value={name} onChangeText={setName} placeholder={slug(label) || "nama-akun"} />
        <Field label="Username / email" value={username} onChangeText={setUsername} autoComplete="off" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="off" placeholder={id ? "Kosongkan untuk mempertahankan" : ""} />
        <Text size="sm" tone="muted" weight="500">Domain (satu per baris)</Text>
        <CodeInput value={domains} onChangeText={setDomains} style={{ minHeight: 70 }} placeholder="example.com" />
        <Row style={{ justifyContent: "space-between" }}>
          <View style={{ flex: 1 }}><Text>Sembunyikan username dari agent</Text></View>
          <Switch value={hideUsername} onValueChange={setHideUsername} />
        </Row>
      </Card>
      {error ? <Notice text={error} /> : null}
      <Button title="Simpan" variant="primary" onPress={save} loading={busy} disabled={!label.trim() || !username.trim() || !lines(domains).length || (!id && !password)} />
    </Screen>
  );
}
