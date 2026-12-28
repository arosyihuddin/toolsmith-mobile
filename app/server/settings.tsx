/** What the app may do in Server Mode on this instance (console features/server/ServerActionsSettings.svelte). */
import { router } from "expo-router";
import { Ban, KeyRound, Lock, Plus, Power, ShieldCheck, X } from "lucide-react-native";
import { FormSheet } from "../../src/ui/FormSheet";
import { useCallback, useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { serverError } from "../../src/lib/server";
import { useSession } from "../../src/session/SessionProvider";
import { errorMessage } from "../../src/shared/http";
import { serverApi, type BuiltInRule, type ServerActionSettings } from "../../src/shared/server";
import { fonts, radius, space, useTheme } from "../../src/theme";
import { Button, Card, Field, IconTile, Notice, Row, Screen, SkeletonList, Switch, Text } from "../../src/ui";

export default function ServerSettingsScreen() {
  const t = useTheme();
  const { activeInstance, instanceId } = useSession();
  const [settings, setSettings] = useState<ServerActionSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState("");
  const [showBlocked, setShowBlocked] = useState(false);
  const ruleLabel = (rule: BuiltInRule) => (rule.match === "contains" ? `*${rule.name}*` : rule.name);
  const chip = { borderRadius: radius.sm, borderWidth: 0.5, borderColor: t.line, paddingHorizontal: space(2), paddingVertical: 3 } as const;
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    try { setSettings(await serverApi.actionSettings()); setError(""); }
    catch (e) { setError(serverError(e, "Pengaturan aksi server tidak bisa dimuat")); }
  }, []);
  useEffect(() => { setSettings(null); void load(); }, [instanceId, load]);

  async function save(patch: Partial<Pick<ServerActionSettings, "enabled" | "protected">>) {
    if (!settings || saving) return;
    setSaving(true);
    try { const next = await serverApi.saveActionSettings(patch); setSettings((s) => ({ ...(s as ServerActionSettings), ...next })); setError(""); }
    catch (e) { setError(errorMessage(e, "Pengaturan aksi server tidak bisa disimpan")); }
    finally { setSaving(false); }
  }
  function addProtected() {
    const name = draft.trim();
    setDraft(""); setAdding(false);
    if (!name || !settings || settings.protected.includes(name)) return;
    void save({ protected: [...settings.protected, name] });
  }

  const tile = (Icon: typeof Power) => <IconTile><Icon size={18} color={t.fgMuted} /></IconTile>;

  return (
    <Screen>
      <Text size="sm" tone="subtle">Aksi yang boleh dijalankan app di Server Mode. Berlaku untuk instance {activeInstance?.name ?? "ini"}.</Text>
      {error ? <Notice text={error} /> : null}
      {!settings && !error ? <SkeletonList rows={3} /> : null}
      {settings ? (
        <>
          <Card style={{ gap: space(3) }}>
            <Row style={{ alignItems: "flex-start" }}>
              {tile(Power)}
              <View style={{ flex: 1, gap: 2 }}>
                <Text weight="500">Izinkan aksi server</Text>
                <Text size="xs" tone="subtle">Start, stop dan restart service Docker, systemd dan PM2, tes dan reload nginx, serta membersihkan image dan cache build Docker. Setiap aksi tetap minta konfirmasi dan dicatat di riwayat.</Text>
              </View>
              <Switch value={settings.enabled} disabled={saving} onValueChange={(v) => void save({ enabled: v })} />
            </Row>
          </Card>
          <Card style={{ gap: space(3) }}>
            <Row style={{ alignItems: "flex-start" }}>
              {tile(KeyRound)}
              <View style={{ flex: 1, gap: 2 }}>
                <Text weight="500">Unit systemd sistem</Text>
                <Text size="xs" tone="subtle">{settings.sudoConfigured ? "Memakai password sudo yang tersimpan untuk instance ini." : "Butuh password sudo. Tanpa itu, hanya service user, Docker dan PM2 yang bisa diubah."}</Text>
              </View>
            </Row>
            <Button title={settings.sudoConfigured ? "Ubah password sudo" : "Atur password sudo"} size="sm" onPress={() => router.push({ pathname: "/tool/[name]", params: { name: "sudo_exec" } })} />
          </Card>
          <Card style={{ gap: space(3) }}>
            <Row style={{ alignItems: "flex-start" }}>
              {tile(ShieldCheck)}
              <View style={{ flex: 1, gap: 2 }}>
                <Text weight="500">Service dilindungi</Text>
                <Text size="xs" tone="subtle">Untuk stop atau restart service ini, namanya harus diketik ulang dulu.</Text>
              </View>
            </Row>
            {settings.builtIn ? (
              <View style={{ gap: space(1.5) }}>
                <Text size="xs" tone="muted" weight="500">Bawaan</Text>
                <Row style={{ flexWrap: "wrap", gap: space(1.5) }}>
                  {settings.builtIn.protected.map((rule) => (
                    <Row key={rule.name} style={{ ...chip, gap: 4, backgroundColor: t.surfaceActive }}>
                      <Lock size={11} color={t.fgFaint} />
                      <Text size="xs" tone="subtle" style={{ fontFamily: fonts.mono }}>{ruleLabel(rule)}</Text>
                    </Row>
                  ))}
                </Row>
                <Text size="xs" tone="faint">Nama bertanda * berlaku untuk semua service yang mengandung kata itu, mis. postgresql@16-main.</Text>
              </View>
            ) : null}
            <Text size="xs" tone="muted" weight="500">Tambahan</Text>
            {!settings.protected.length ? <Text size="xs" tone="subtle">Belum ada. Tambahkan service milikmu yang tidak boleh mati tanpa sengaja.</Text> : null}
            {settings.protected.length ? (
              <Row style={{ flexWrap: "wrap", gap: space(1.5) }}>
                {settings.protected.map((name) => (
                  <Row key={name} style={{ gap: 4, borderRadius: radius.sm, borderWidth: 0.5, borderColor: t.line, paddingLeft: space(2), paddingRight: space(1), paddingVertical: 3 }}>
                    <Text size="xs" tone="muted" style={{ fontFamily: fonts.mono }}>{name}</Text>
                    <Pressable hitSlop={8} disabled={saving} accessibilityLabel={`Hapus ${name}`} onPress={() => void save({ protected: settings.protected.filter((x) => x !== name) })}><X size={13} color={t.fgFaint} /></Pressable>
                  </Row>
                ))}
              </Row>
            ) : null}
            <Button title="Tambah" size="sm" icon={<Plus size={14} color={t.accent} />} disabled={saving} onPress={() => { setDraft(""); setAdding(true); }} />
          </Card>
          {settings.builtIn ? (
            <Card style={{ gap: space(3) }}>
              <Row style={{ alignItems: "flex-start" }}>
                {tile(Ban)}
                <View style={{ flex: 1, gap: 2 }}>
                  <Text weight="500">Tidak bisa diubah</Text>
                  <Text size="xs" tone="subtle">Service inti sistem dan Toolsmith sendiri tidak punya tombol aksi di console, supaya server tidak kehilangan akses.</Text>
                </View>
              </Row>
              <Pressable accessibilityRole="button" onPress={() => setShowBlocked((v) => !v)}>
                <Text size="xs" weight="500" style={{ color: t.accent }}>{showBlocked ? "Sembunyikan daftar" : `Lihat ${settings.builtIn.blocked.length} service`}</Text>
              </Pressable>
              {showBlocked ? (
                <Row style={{ flexWrap: "wrap", gap: space(1.5) }}>
                  {settings.builtIn.blocked.map((rule) => (
                    <View key={rule.name} style={chip}><Text size="xs" tone="subtle" style={{ fontFamily: fonts.mono }}>{rule.name}</Text></View>
                  ))}
                </Row>
              ) : null}
            </Card>
          ) : null}
        </>
      ) : null}
      <FormSheet visible={adding} title="Service dilindungi" onClose={() => setAdding(false)} confirmLabel="Tambah" confirmDisabled={!draft.trim()} busy={saving} onConfirm={addProtected}>
        <Text size="sm" tone="subtle">Untuk stop atau restart service ini, namanya harus diketik ulang.</Text>
        <Field label="Nama service" value={draft} onChangeText={setDraft} placeholder="mis. api atau myapp.service" autoCapitalize="none" autoCorrect={false} autoFocus onSubmitEditing={addProtected} />
      </FormSheet>
    </Screen>
  );
}
