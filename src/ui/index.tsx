/** Small set of primitives matching the console's quiet, monochrome style. */
import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
  type RefreshControlProps,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type ViewStyle,
} from "react-native";
import { font, radius, space, useTheme } from "../theme";

type Tone = "default" | "muted" | "subtle" | "faint" | "danger" | "success" | "warning" | "accent";

export function Text({ tone = "default", size = "md", weight, style, ...rest }: TextProps & { tone?: Tone; size?: keyof typeof font; weight?: "400" | "500" | "600" | "700" }) {
  const t = useTheme();
  const color = { default: t.fg, muted: t.fgMuted, subtle: t.fgSubtle, faint: t.fgFaint, danger: t.danger, success: t.success, warning: t.warning, accent: t.accent }[tone];
  return <RNText {...rest} style={[{ color, fontSize: font[size], fontWeight: weight }, style]} />;
}

export function Screen({ children, refreshControl, padded = true }: { children: ReactNode; refreshControl?: React.ReactElement<RefreshControlProps>; padded?: boolean }) {
  const t = useTheme();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: t.surface }}
      contentContainerStyle={padded ? { padding: space(4), gap: space(3), paddingBottom: space(10) } : undefined}
      refreshControl={refreshControl}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <View style={[{ backgroundColor: t.surfaceRaised, borderColor: t.line, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.lg, padding: space(4), gap: space(2) }, style]}>
      {children}
    </View>
  );
}

export function Button({
  title,
  onPress,
  variant = "secondary",
  loading,
  disabled,
  icon,
}: {
  title: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  loading?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
}) {
  const t = useTheme();
  const bg = { primary: t.accent, secondary: t.button, danger: t.dangerTint, ghost: "transparent" }[variant];
  const fg = { primary: t.accentFg, secondary: t.fg, danger: t.danger, ghost: t.fgMuted }[variant];
  const border = variant === "secondary" ? t.fieldLine : "transparent";
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => ({
        height: 44,
        paddingHorizontal: space(4),
        borderRadius: radius.md,
        backgroundColor: bg,
        borderColor: border,
        borderWidth: StyleSheet.hairlineWidth,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: space(2),
        opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
      })}
    >
      {loading ? <ActivityIndicator color={fg} /> : icon}
      <RNText style={{ color: fg, fontSize: font.md, fontWeight: "600" }}>{title}</RNText>
    </Pressable>
  );
}

export function Field({ label, hint, ...props }: TextInputProps & { label: string; hint?: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: space(1.5) }}>
      <Text size="sm" tone="muted" weight="500">{label}</Text>
      <TextInput
        placeholderTextColor={t.fgFaint}
        autoCapitalize="none"
        autoCorrect={false}
        {...props}
        style={{ height: 44, borderRadius: radius.md, backgroundColor: t.field, borderColor: t.fieldLine, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: space(3), color: t.fg, fontSize: font.md }}
      />
      {hint ? <Text size="xs" tone="faint">{hint}</Text> : null}
    </View>
  );
}

export function Badge({ label, tone = "default" }: { label: string; tone?: "default" | "success" | "warning" | "danger" | "info" }) {
  const t = useTheme();
  const map = {
    default: [t.surfaceHover, t.fgMuted],
    success: [t.successTint, t.success],
    warning: [t.warningTint, t.warning],
    danger: [t.dangerTint, t.danger],
    info: [t.infoTint, t.info],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={{ backgroundColor: bg, borderRadius: radius.sm, paddingHorizontal: space(2), paddingVertical: 2, alignSelf: "flex-start" }}>
      <RNText style={{ color: fg, fontSize: font.xs, fontWeight: "600" }}>{label}</RNText>
    </View>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: "row", alignItems: "center", gap: space(2) }, style]}>{children}</View>;
}

export function Notice({ text, tone = "danger" }: { text: string; tone?: "danger" | "warning" | "info" }) {
  const t = useTheme();
  const bg = { danger: t.dangerTint, warning: t.warningTint, info: t.infoTint }[tone];
  const fg = { danger: t.danger, warning: t.warning, info: t.info }[tone];
  return (
    <View style={{ backgroundColor: bg, borderRadius: radius.md, padding: space(3) }}>
      <RNText style={{ color: fg, fontSize: font.sm }}>{text}</RNText>
    </View>
  );
}

export function EmptyState({ title, body }: { title: string; body?: string }) {
  return (
    <View style={{ alignItems: "center", paddingVertical: space(10), gap: space(1) }}>
      <Text weight="600">{title}</Text>
      {body ? <Text size="sm" tone="subtle" style={{ textAlign: "center" }}>{body}</Text> : null}
    </View>
  );
}

export function Loading() {
  const t = useTheme();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: t.surface }}>
      <ActivityIndicator color={t.fgSubtle} />
    </View>
  );
}

/** Tappable list row with optional subtitle and trailing content. */
export function ListRow({ title, subtitle, trailing, onPress, onLongPress, first, icon }: { title: string; subtitle?: string; trailing?: ReactNode; onPress?: () => void; onLongPress?: () => void; first?: boolean; icon?: ReactNode }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={!onPress && !onLongPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: space(3),
        minHeight: 48,
        paddingVertical: space(2),
        borderTopColor: t.line,
        borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      {icon}
      <View style={{ flex: 1, gap: 2 }}>
        <RNText style={{ color: t.fg, fontSize: font.md }} numberOfLines={1}>{title}</RNText>
        {subtitle ? <RNText style={{ color: t.fgSubtle, fontSize: font.xs }} numberOfLines={2}>{subtitle}</RNText> : null}
      </View>
      {trailing}
    </Pressable>
  );
}

/** Horizontal pill selector. */
export function Segmented<T extends string>({ options, value, onChange, disabled }: { options: { value: T; label: string }[]; value: T | null; onChange: (v: T) => void; disabled?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space(1.5) }}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            disabled={disabled}
            onPress={() => onChange(o.value)}
            style={{ paddingHorizontal: space(3), paddingVertical: space(1.5), borderRadius: radius.md, backgroundColor: active ? t.accent : t.surfaceHover, opacity: disabled ? 0.5 : 1 }}
          >
            <RNText style={{ color: active ? t.accentFg : t.fgMuted, fontSize: font.sm, fontWeight: "500" }}>{o.label}</RNText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function SearchField(props: TextInputProps) {
  const t = useTheme();
  return (
    <TextInput
      placeholder="Cari…"
      placeholderTextColor={t.fgFaint}
      autoCapitalize="none"
      autoCorrect={false}
      clearButtonMode="while-editing"
      {...props}
      style={{ height: 40, borderRadius: radius.md, backgroundColor: t.field, borderColor: t.fieldLine, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: space(3), color: t.fg, fontSize: font.md }}
    />
  );
}

/** Multiline monospace input (editors, JSON, SKILL.md). */
export function CodeInput(props: TextInputProps) {
  const t = useTheme();
  return (
    <TextInput
      multiline
      autoCapitalize="none"
      autoCorrect={false}
      spellCheck={false}
      textAlignVertical="top"
      placeholderTextColor={t.fgFaint}
      {...props}
      style={[{ minHeight: 160, borderRadius: radius.md, backgroundColor: t.field, borderColor: t.fieldLine, borderWidth: StyleSheet.hairlineWidth, padding: space(3), color: t.fg, fontSize: font.sm, fontFamily: "monospace" }, props.style]}
    />
  );
}

/** Read-only monospace block. */
export function Mono({ text, maxLines }: { text: string; maxLines?: number }) {
  const t = useTheme();
  return (
    <View style={{ backgroundColor: t.surfaceHover, borderRadius: radius.md, padding: space(3) }}>
      <RNText selectable style={{ color: t.fgMuted, fontSize: font.xs, fontFamily: "monospace" }} numberOfLines={maxLines}>{text}</RNText>
    </View>
  );
}

export function SectionTitle({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <Row style={{ justifyContent: "space-between", marginTop: space(2) }}>
      <Text size="sm" tone="subtle" weight="600">{title}</Text>
      {action}
    </Row>
  );
}
