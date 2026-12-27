import { Lock, Network, ShieldCheck } from "lucide-react-native";
import { KeyboardAvoidingView, Platform, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { InstanceForm } from "../src/components/InstanceForm";
import { useSession } from "../src/session/SessionProvider";
import { space, useTheme } from "../src/theme";
import { IconTile, Row, Screen, Text } from "../src/ui";
import { Logo } from "../src/ui/Logo";

function Point({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <Row style={{ gap: space(3) }}>
      <IconTile size={30}>{icon}</IconTile>
      <Text size="sm" tone="muted" style={{ flex: 1 }}>{text}</Text>
    </Row>
  );
}

export default function SetupScreen() {
  const t = useTheme();
  const { addInstance } = useSession();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.surface }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Screen>
          <View style={{ width: "100%", maxWidth: 520, alignSelf: "center", gap: space(4) }}>
            <View style={{ alignItems: "center", gap: space(2), marginTop: space(10), marginBottom: space(2) }}>
              <Logo size={64} />
              <Text size="title" weight="700" style={{ marginTop: space(3) }}>Toolsmith</Text>
              <Text tone="subtle" style={{ textAlign: "center" }}>Kelola Toolsmith MCP dari HP lewat Tailscale.</Text>
            </View>
            <InstanceForm submitLabel="Hubungkan" onSubmit={async (input) => { await addInstance(input); }} />
            <View style={{ gap: space(3), marginTop: space(2) }}>
              <Point icon={<Network size={15} color={t.fgMuted} />} text="Terhubung langsung ke runtime di komputermu, tanpa server perantara." />
              <Point icon={<Lock size={15} color={t.fgMuted} />} text="Token disimpan terenkripsi di perangkat ini (Keystore / Keychain)." />
              <Point icon={<ShieldCheck size={15} color={t.fgMuted} />} text="Setujui atau tolak permintaan tool dari mana saja." />
            </View>
          </View>
        </Screen>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
