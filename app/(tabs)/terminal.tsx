import { KeyboardAvoidingView, Platform } from "react-native";
import { TerminalPanel } from "../../src/terminal/TerminalPanel";

export default function TerminalTab() {
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <TerminalPanel scope="general" />
    </KeyboardAvoidingView>
  );
}
