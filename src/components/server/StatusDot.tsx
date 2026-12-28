import { View } from "react-native";
import type { Dot } from "../../lib/server";
import { useTheme } from "../../theme";

export function StatusDot({ tone, size = 8 }: { tone: Dot; size?: number }) {
  const t = useTheme();
  const color = { success: t.success, warning: t.warning, danger: t.danger, muted: t.fgFaint }[tone];
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />;
}
