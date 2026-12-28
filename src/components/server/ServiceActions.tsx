/** Start/stop/restart and nginx actions for one service (console features/server/ServiceActions.svelte). */
import { router } from "expo-router";
import { FlaskConical, Play, RefreshCcw, RotateCw, Settings2, Square } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, View } from "react-native";
import { errorMessage } from "../../shared/http";
import { serverApi, type ServerAction, type ServerActionInfo, type ServerService } from "../../shared/server";
import { space, useTheme } from "../../theme";
import { FormSheet } from "../../ui/FormSheet";
import { Button, Card, Field, Mono, Row, Text } from "../../ui";

const ICONS: Record<ServerAction, typeof Play> = { start: Play, stop: Square, restart: RotateCw, reload: RefreshCcw, "compose-restart": RotateCw, "nginx-test": FlaskConical, "nginx-reload": RefreshCcw, "docker-prune": Square, terminate: Square, kill: Square };

function describe(item: ServerActionInfo, s: ServerService): string {
  const name = s.name;
  switch (item.action) {
    case "stop": return `${name} akan dihentikan dan tidak melayani permintaan sampai dijalankan lagi.`;
    case "restart": return `${name} akan dihentikan lalu dijalankan lagi. Permintaan yang sedang berjalan bisa terputus.`;
    case "reload": return `${name} memuat ulang aplikasinya tanpa jeda layanan.`;
    case "compose-restart": return `Semua container di project Compose "${s.group ?? name}" akan di-restart satu per satu.`;
    case "nginx-reload": return "Config nginx dites dulu. Reload hanya dijalankan kalau tesnya lolos.";
    case "nginx-test": return "Menjalankan nginx -t untuk memeriksa config tanpa mengubah apa pun.";
    default: return `${name} akan dijalankan.`;
  }
}

export function ServiceActions({ service, onDone }: { service: ServerService; onDone: () => void }) {
  const t = useTheme();
  const [actions, setActions] = useState<ServerActionInfo[] | null>(null);
  const [blocked, setBlocked] = useState("");
  const [running, setRunning] = useState("");
  const [typedFor, setTypedFor] = useState<ServerActionInfo | null>(null);
  const [typed, setTyped] = useState("");
  const [output, setOutput] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await serverApi.availableActions(service.id);
      setActions(r.actions); setBlocked(r.blockedReason ?? "");
    } catch {
      setActions([]); setBlocked("");
    }
  }, [service.id]);
  useEffect(() => { setActions(null); setOutput(null); void load(); }, [load]);

  const notAllowed = !!actions?.length && actions.every((a) => a.disabledReason?.startsWith("Aksi server belum diizinkan"));

  async function run(item: ServerActionInfo, confirm?: string) {
    setTypedFor(null); setTyped("");
    setRunning(item.action);
    try {
      const r = await serverApi.runAction(service.id, item.action, confirm);
      setOutput(r.output ? { ok: r.record.ok, text: r.output } : null);
      Alert.alert(r.record.ok ? `${item.label}: ${service.name}` : `${item.label} gagal: ${service.name}`, r.record.message);
      onDone();
    } catch (e) {
      Alert.alert(`${item.label} ditolak`, errorMessage(e, "Aksi tidak bisa dijalankan"));
    } finally {
      setRunning("");
      await load();
    }
  }

  function ask(item: ServerActionInfo) {
    // Read-only checks run straight away; everything else is confirmed first.
    if (item.action === "nginx-test") { void run(item); return; }
    if (item.confirm === "typed") { setTyped(""); setTypedFor(item); return; }
    Alert.alert(`${item.label} ${service.name}?`, describe(item, service), [
      { text: "Batal", style: "cancel" },
      { text: item.label, style: item.danger ? "destructive" : "default", onPress: () => void run(item) },
    ]);
  }

  if (blocked) return <Text size="xs" tone="subtle">{blocked}</Text>;
  if (!actions?.length) return null;

  return (
    <>
      <Card style={{ gap: space(3) }}>
        {notAllowed ? (
          <>
            <Text size="sm" tone="subtle">Aksi server belum diizinkan untuk instance ini.</Text>
            <Button title="Buka pengaturan" size="sm" icon={<Settings2 size={14} color={t.accent} />} onPress={() => router.push("/server/settings")} />
          </>
        ) : (
          <>
            <Row style={{ flexWrap: "wrap", gap: space(2) }}>
              {actions.map((item) => {
                const Icon = ICONS[item.action];
                const color = item.danger ? t.danger : t.accent;
                return (
                  <Button key={item.action} title={item.label} size="sm" variant={item.danger ? "danger" : "secondary"}
                    disabled={!!running || !!item.disabledReason}
                    icon={running === item.action ? <ActivityIndicator size="small" color={color} /> : <Icon size={14} color={color} />}
                    onPress={() => ask(item)} />
                );
              })}
            </Row>
            {actions.filter((a) => a.disabledReason).map((a) => <Text key={a.action} size="xs" tone="faint">{a.label}: {a.disabledReason}</Text>)}
            {actions.some((a) => a.disabledReason?.includes("sudo")) ? <Button title="Atur password sudo" size="sm" variant="ghost" onPress={() => router.push({ pathname: "/tool/[name]", params: { name: "sudo_exec" } })} /> : null}
          </>
        )}
        {output ? <View style={{ gap: space(1) }}><Text size="xs" style={{ color: output.ok ? t.fgSubtle : t.danger }}>Output</Text><Mono text={output.text} maxLines={20} /></View> : null}
      </Card>

      <FormSheet visible={!!typedFor} title={typedFor ? `${typedFor.label} ${service.name}?` : ""} onClose={() => setTypedFor(null)}
        confirmLabel={typedFor?.label ?? "OK"} confirmDisabled={typed.trim() !== service.name} onConfirm={() => typedFor && void run(typedFor, typed.trim())}>
        {typedFor ? <Text tone="muted">{describe(typedFor, service)}</Text> : null}
        <Text size="sm" tone="muted">Service ini dilindungi. Ketik {service.name} untuk melanjutkan.</Text>
        <Field label="Nama service" value={typed} onChangeText={setTyped} autoCapitalize="none" autoCorrect={false} autoFocus />
      </FormSheet>
    </>
  );
}
