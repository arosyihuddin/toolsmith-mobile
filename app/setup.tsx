import { KeyboardAvoidingView, Platform, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { InstanceForm } from "../src/components/InstanceForm";
import { useSession } from "../src/session/SessionProvider";
import { space, useTheme } from "../src/theme";
import { Screen, Text } from "../src/ui";
import { Logo } from "../src/ui/Logo";

export default function SetupScreen() {
  const t = useTheme();
  const { addInstance } = useSession();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.surface }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Screen>
          <View style={{ gap: space(1), marginTop: space(8), marginBottom: space(4) }}>
            <Logo size={48} />
            <Text size="xl" weight="700" style={{ marginTop: space(3) }}>Toolsmith</Text>
            <Text tone="subtle">Tambahkan instance Toolsmith yang ingin kamu kelola.</Text>
          </View>
          <InstanceForm submitLabel="Hubungkan" onSubmit={async (input) => { await addInstance(input); }} />
        </Screen>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
