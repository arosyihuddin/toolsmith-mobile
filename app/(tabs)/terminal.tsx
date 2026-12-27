/** Full-screen terminal (tab bar hidden), like a plain terminal app. */
import { router } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { KeyboardAvoidingView, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { xtermThemes } from "../../src/shared/terminal-themes";
import { TerminalPanel } from "../../src/terminal/TerminalPanel";
import { useTheme } from "../../src/theme";

export default function TerminalTab() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const bg = xtermThemes[t.dark ? "dark" : "light"].background;
  const fg = t.dark ? "#E6E6E6" : "#1F1F1F";
  const dim = t.dark ? "#8A8A8A" : "#6B6B6B";
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={{ flex: 1, paddingTop: insets.top, paddingBottom: insets.bottom }}>
        <TerminalPanel
          scope="general"
          autoCreate
          flat={{ bg, fg, dim, active: t.dark ? "#2A2A2A" : "#E2E2E2", line: t.dark ? "#2A2A2A" : "#D6D6D6" }}
          leading={
            <Pressable accessibilityLabel="Keluar dari terminal" onPress={() => router.navigate("/")} hitSlop={8} style={({ pressed }) => ({ width: 40, height: 40, marginLeft: 4, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? (t.dark ? "#2A2A2A" : "#E2E2E2") : "transparent" })}>
              <ChevronLeft size={22} color={fg} />
            </Pressable>
          }
        />
      </View>
    </KeyboardAvoidingView>
  );
}
