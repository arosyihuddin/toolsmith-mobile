import { Fingerprint } from "lucide-react-native";
import { useEffect } from "react";
import { View } from "react-native";
import { useSession } from "../src/session/SessionProvider";
import { space, useTheme } from "../src/theme";
import { Button, Text } from "../src/ui";
import { Logo } from "../src/ui/Logo";

export default function LockScreen() {
  const t = useTheme();
  const { unlock } = useSession();
  useEffect(() => { void unlock(); }, [unlock]);
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: space(3), padding: space(8), backgroundColor: t.surface }}>
      <Logo size={64} />
      <Text size="title" weight="700" style={{ marginTop: space(3) }}>Toolsmith terkunci</Text>
      <Text tone="subtle" style={{ textAlign: "center", maxWidth: 320 }}>Buka dengan sidik jari atau Face ID untuk melanjutkan.</Text>
      <View style={{ width: "100%", maxWidth: 320, marginTop: space(6) }}>
        <Button title="Buka kunci" variant="primary" icon={<Fingerprint size={18} color={t.accentFg} />} onPress={() => void unlock()} />
      </View>
    </View>
  );
}
