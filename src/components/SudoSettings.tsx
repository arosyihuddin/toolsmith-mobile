/** Root-command whitelist and sudo password for the sudo_exec tool. */
import { Plus, Trash2 } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { rootCommandsApi, type RootCommandConfig, type RootCommandRule } from "../shared/api";
import { errorMessage } from "../shared/http";
import { space, useTheme } from "../theme";
import { Button, Card, Field, Notice, Row, Text, Switch } from "../ui";

export function SudoSettings() {
  const t = useTheme();
  const [config, setConfig] = useState<RootCommandConfig | null>(null);
  const [rules, setRules] = useState<RootCommandRule[]>([]);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    rootCommandsApi.get().then((c) => { setConfig(c); setRules(c.rules); }).catch((e) => setError(errorMessage(e, "Gagal memuat whitelist sudo")));
  }, []);

  const run = async (key: string, action: () => Promise<RootCommandConfig>) => {
    setBusy(key); setError(null);
    try { const c = await action(); setConfig(c); setRules(c.rules); setPassword(""); } catch (e) { setError(errorMessage(e, "Gagal menyimpan")); } finally { setBusy(null); }
  };
  const update = (i: number, patch: Partial<RootCommandRule>) => setRules((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  if (!config) return error ? <Notice text={error} /> : null;
  return (
    <>
      <Card>
        <Text weight="600">Whitelist sudo</Text>
        <Text size="sm" tone="subtle">Hanya perintah di daftar ini yang boleh dijalankan sebagai root. Argumen dipisah spasi; kosongkan untuk mengizinkan argumen apa pun.</Text>
        {rules.map((rule, i) => (
          <View key={i} style={{ gap: space(2), padding: space(3), borderRadius: 8, backgroundColor: t.surfaceHover }}>
            <Row style={{ justifyContent: "space-between" }}>
              <Row><Switch value={rule.enabled} onValueChange={(v) => update(i, { enabled: v })} /><Text size="sm">{rule.enabled ? "Aktif" : "Nonaktif"}</Text></Row>
              <Pressable hitSlop={10} onPress={() => setRules((r) => r.filter((_, j) => j !== i))}><Trash2 size={16} color={t.fgSubtle} /></Pressable>
            </Row>
            <Field label="Perintah" value={rule.command} onChangeText={(v) => update(i, { command: v })} placeholder="/usr/bin/systemctl" />
            <Field label="Argumen" value={rule.args.join(" ")} onChangeText={(v) => update(i, { args: v.split(/\s+/).filter(Boolean) })} placeholder="restart nginx" />
          </View>
        ))}
        <Button title="Tambah perintah" variant="ghost" icon={<Plus size={16} color={t.fgMuted} />} onPress={() => setRules((r) => [...r, { command: "", args: [], enabled: true }])} />
        <Button title="Simpan whitelist" variant="primary" loading={busy === "rules"} disabled={rules.some((r) => !r.command.trim())} onPress={() => void run("rules", () => rootCommandsApi.save({ rules: rules.map((r) => ({ ...r, command: r.command.trim() })) }))} />
      </Card>
      <Card>
        <Text weight="600">Password sudo</Text>
        <Text size="sm" tone="subtle">{config.passwordConfigured ? "Password sudo sudah tersimpan terenkripsi di runtime." : "Password sudo belum dikonfigurasi."}</Text>
        {!config.encryptionConfigured ? <Notice tone="warning" text="security.encryption_key belum diatur di runtime, jadi password tidak bisa disimpan." /> : null}
        <Field label={config.passwordConfigured ? "Password baru" : "Password"} value={password} onChangeText={setPassword} secureTextEntry autoComplete="off" />
        <Row>
          <View style={{ flex: 1 }}><Button title="Simpan password" variant="primary" loading={busy === "pw"} disabled={!password || !config.encryptionConfigured} onPress={() => void run("pw", () => rootCommandsApi.savePassword({ password }))} /></View>
          {config.passwordConfigured ? (
            <View style={{ flex: 1 }}>
              <Button title="Hapus" variant="danger" loading={busy === "clear"} onPress={() => Alert.alert("Hapus password sudo?", "sudo_exec tidak bisa jalan sampai password diisi lagi.", [{ text: "Batal", style: "cancel" }, { text: "Hapus", style: "destructive", onPress: () => void run("clear", () => rootCommandsApi.savePassword({ clearPassword: true })) }])} />
            </View>
          ) : null}
        </Row>
      </Card>
      {error ? <Notice text={error} /> : null}
    </>
  );
}
