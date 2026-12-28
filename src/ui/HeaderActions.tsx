/**
 * Page actions in the navigation header, the same on every screen: icon
 * buttons on the right (add, edit, delete, share, clear…). Row actions and a
 * form's own submit button stay in the page.
 */
import type { LucideIcon } from "lucide-react-native";
import { ActivityIndicator, Pressable } from "react-native";
import { tr } from "../i18n";
import { space, useTheme } from "../theme";
import { Row } from "./index";

export interface HeaderAction {
  icon: LucideIcon;
  /** Spoken label; also what a long press would describe. */
  label: string;
  onPress: () => void;
  tone?: "accent" | "danger";
  disabled?: boolean;
  busy?: boolean;
  hidden?: boolean;
}

export function HeaderActions({ actions }: { actions: HeaderAction[] }) {
  const t = useTheme();
  const shown = actions.filter((a) => !a.hidden);
  if (!shown.length) return null;
  return (
    <Row style={{ gap: space(5) }}>
      {shown.map(({ icon: Icon, label, onPress, tone = "accent", disabled, busy }) => {
        const color = disabled ? t.fgFaint : tone === "danger" ? t.danger : t.accent;
        return (
          <Pressable key={label} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr(label)} disabled={disabled || busy} onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}>
            {busy ? <ActivityIndicator size="small" color={color} /> : <Icon size={20} color={color} />}
          </Pressable>
        );
      })}
    </Row>
  );
}
