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
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: space(4), padding: space(6), backgroundColor: t.surface }}>
      <Logo size={56} />
      <Text size="xl" weight="700">Toolsmith terkunci</Text>
      <Text tone="subtle" style={{ textAlign: "center" }}>Gunakan sidik jari atau Face ID untuk membuka.</Text>
      <Button title="Buka" variant="primary" onPress={() => void unlock()} />
    </View>
  );
}
