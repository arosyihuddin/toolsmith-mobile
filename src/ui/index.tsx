/**
 * UI primitives. Same quiet, monochrome language as toolsmith-console
 * (solid surfaces, hairline borders, indigo accent only for primary actions),
 * shaped for touch: roomy rows, rounded cards, large titles, soft motion.
 */
import { Inbox, Search } from "lucide-react-native";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Animated, Easing, Pressable, ScrollView, StyleSheet, TextInput, View, type RefreshControlProps, type StyleProp, type TextInputProps, type TextProps, type ViewStyle } from "react-native";
import { RNText } from "../i18n/text";
import { font, radius, space, useTheme } from "../theme";
import { tr } from "../i18n";

type Tone = "default" | "muted" | "subtle" | "faint" | "danger" | "success" | "warning" | "accent";

export function Text({ tone = "default", size = "md", weight, style, ...rest }: TextProps & { tone?: Tone; size?: keyof typeof font; weight?: "400" | "500" | "600" | "700" }) {
  const t = useTheme();
  const color = { default: t.fg, muted: t.fgMuted, subtle: t.fgSubtle, faint: t.fgFaint, danger: t.danger, success: t.success, warning: t.warning, accent: t.accent }[tone];
  const lineHeight = size === "title" ? 36 : size === "xl" ? 28 : undefined;
  return <RNText {...rest} style={[{ color, fontSize: font[size], fontWeight: weight, lineHeight, letterSpacing: size === "title" || size === "xl" ? -0.4 : 0 }, style]} />;
}

/** Extra bottom space a screen needs (e.g. under a floating bar). */
export const ScreenInsetContext = createContext(0);

export function Screen({ children, refreshControl, padded = true }: { children: ReactNode; refreshControl?: React.ReactElement<RefreshControlProps>; padded?: boolean }) {
  const t = useTheme();
  const inset = useContext(ScreenInsetContext);
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: t.surface }}
      contentContainerStyle={padded ? { paddingHorizontal: space(4), paddingTop: space(2), gap: space(3), paddingBottom: space(10) + inset } : undefined}
      refreshControl={refreshControl}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  );
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const t = useTheme();
  const base: ViewStyle = { backgroundColor: t.surfaceRaised, borderColor: t.line, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.lg, padding: space(4), gap: space(2.5) };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [base, pressed && { backgroundColor: t.surfaceHover, transform: [{ scale: 0.99 }] }, style]}>
      {children}
    </Pressable>
  );
}

export function Button({
  title,
  onPress,
  variant = "secondary",
  loading,
  disabled,
  icon,
  size = "md",
}: {
  title: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  loading?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  size?: "sm" | "md";
}) {
  const t = useTheme();
  const bg = { primary: t.accent, secondary: t.button, danger: t.dangerTint, ghost: "transparent" }[variant];
  const pressedBg = { primary: t.accent, secondary: t.surfaceHover, danger: t.dangerTint, ghost: t.surfaceHover }[variant];
  const fg = { primary: t.accentFg, secondary: t.fg, danger: t.danger, ghost: t.fgMuted }[variant];
  const border = variant === "secondary" ? t.fieldLine : "transparent";
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => ({
        height: size === "sm" ? 36 : 46,
        paddingHorizontal: size === "sm" ? space(3) : space(4),
        borderRadius: radius.md,
        backgroundColor: pressed ? pressedBg : bg,
        borderColor: border,
        borderWidth: StyleSheet.hairlineWidth,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: space(2),
        opacity: disabled ? 0.45 : pressed && variant === "primary" ? 0.88 : 1,
        transform: [{ scale: pressed ? 0.98 : 1 }],
      })}
    >
      {loading ? <ActivityIndicator color={fg} size="small" /> : icon}
      <RNText style={{ color: fg, fontSize: size === "sm" ? font.sm : font.md, fontWeight: "600" }}>{title}</RNText>
    </Pressable>
  );
}

export function Field({ label, hint, ...props }: TextInputProps & { label: string; hint?: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: space(1.5) }}>
      <Text size="sm" tone="muted" weight="500">{label}</Text>
      <FocusInput {...props} style={{ height: 48, paddingHorizontal: space(3.5), fontSize: font.md }} />
      {hint ? <Text size="xs" tone="faint" style={{ lineHeight: 17 }}>{hint}</Text> : null}
    </View>
  );
}

/** Text input with the shared field surface and an accent outline while focused. */
function FocusInput({ style, onFocus, onBlur, placeholder, ...props }: TextInputProps) {
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ borderRadius: radius.md, backgroundColor: t.field, borderColor: focused ? t.accent : t.fieldLine, borderWidth: 1 }}>
      <TextInput
        placeholderTextColor={t.fgFaint}
        autoCapitalize="none"
        autoCorrect={false}
        selectionColor={t.accent}
        {...props}
        placeholder={placeholder ? tr(placeholder) : placeholder}
        onFocus={(e) => { setFocused(true); onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); onBlur?.(e); }}
        style={[{ color: t.fg }, style]}
      />
    </View>
  );
}

export function Badge({ label, tone = "default", dot }: { label: string; tone?: "default" | "success" | "warning" | "danger" | "info"; dot?: boolean }) {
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
    <View style={{ backgroundColor: bg, borderRadius: radius.pill, paddingHorizontal: space(2.5), paddingVertical: 3, alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 5 }}>
      {dot ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: fg }} /> : null}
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
    <View style={{ backgroundColor: bg, borderRadius: radius.md, paddingVertical: space(3), paddingHorizontal: space(3.5), flexDirection: "row", gap: space(2.5) }}>
      <View style={{ width: 3, borderRadius: 2, backgroundColor: fg, opacity: 0.6 }} />
      <RNText style={{ color: fg, fontSize: font.sm, lineHeight: 19, flex: 1 }}>{text}</RNText>
    </View>
  );
}

/** Rounded square holding an icon: the leading element of list rows and tiles. */
export function IconTile({ children, tone = "default", size = 34 }: { children: ReactNode; tone?: "default" | "accent" | "success" | "warning" | "danger" | "info"; size?: number }) {
  const t = useTheme();
  const bg = { default: t.surfaceHover, accent: t.accentTint, success: t.successTint, warning: t.warningTint, danger: t.dangerTint, info: t.infoTint }[tone];
  return <View style={{ width: size, height: size, borderRadius: Math.round(size * 0.3), backgroundColor: bg, alignItems: "center", justifyContent: "center" }}>{children}</View>;
}

export function EmptyState({ title, body, icon }: { title: string; body?: string; icon?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ alignItems: "center", paddingVertical: space(12), paddingHorizontal: space(6), gap: space(2) }}>
      <IconTile size={56}>{icon ?? <Inbox size={26} color={t.fgSubtle} strokeWidth={1.6} />}</IconTile>
      <Text weight="600" size="lg" style={{ marginTop: space(2), textAlign: "center" }}>{title}</Text>
      {body ? <Text size="sm" tone="subtle" style={{ textAlign: "center", lineHeight: 20, maxWidth: 420 }}>{body}</Text> : null}
    </View>
  );
}

/** Pulsing placeholder block. */
export function Skeleton({ height = 16, width = "100%", radius: r = radius.sm, style }: { height?: number; width?: number | `${number}%`; radius?: number; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const pulse = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0.5, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return <Animated.View style={[{ height, width, borderRadius: r, backgroundColor: t.surfaceHover, opacity: pulse }, style]} />;
}

/** Card-shaped skeleton list shown while a screen loads. */
export function SkeletonList({ rows = 5 }: { rows?: number }) {
  return (
    <Card>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: space(3), paddingVertical: space(1.5) }}>
          <Skeleton width={34} height={34} radius={10} />
          <View style={{ flex: 1, gap: space(1.5) }}>
            <Skeleton width="55%" height={14} />
            <Skeleton width="80%" height={11} />
          </View>
        </View>
      ))}
    </Card>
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

/** Tappable list row with optional leading icon, subtitle and trailing content. */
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
        minHeight: 52,
        paddingVertical: space(2.5),
        marginHorizontal: -space(2),
        paddingHorizontal: space(2),
        borderRadius: radius.md,
        backgroundColor: pressed ? t.surfaceHover : "transparent",
      })}
    >
      {icon}
      <View style={{ flex: 1, gap: 3 }}>
        <RNText style={{ color: t.fg, fontSize: font.md, fontWeight: "500" }} numberOfLines={1}>{title}</RNText>
        {subtitle ? <RNText style={{ color: t.fgSubtle, fontSize: font.xs, lineHeight: 17 }} numberOfLines={2}>{subtitle}</RNText> : null}
      </View>
      {trailing}
      {!first ? <View pointerEvents="none" style={{ position: "absolute", top: 0, left: icon ? space(2) + 46 : space(2), right: space(2), height: StyleSheet.hairlineWidth, backgroundColor: t.line }} /> : null}
    </Pressable>
  );
}

/** Segmented control: a track with a raised selected segment (wraps when crowded). */
export function Segmented<T extends string>({ options, value, onChange, disabled }: { options: { value: T; label: string }[]; value: T | null; onChange: (v: T) => void; disabled?: boolean }) {
  const t = useTheme();
  const many = options.length > 4;
  return (
    <View style={{ flexDirection: "row", flexWrap: many ? "wrap" : "nowrap", gap: 3, padding: 3, borderRadius: radius.md, backgroundColor: t.surfaceHover, opacity: disabled ? 0.5 : 1, alignSelf: many ? "stretch" : "stretch" }}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            disabled={disabled}
            onPress={() => onChange(o.value)}
            style={{
              flexGrow: 1,
              flexBasis: many ? undefined : 0,
              alignItems: "center",
              paddingHorizontal: space(3),
              paddingVertical: space(2),
              borderRadius: radius.md - 3,
              backgroundColor: active ? t.surfaceRaised : "transparent",
              ...(active ? { shadowColor: "#000", shadowOpacity: t.dark ? 0.3 : 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 1 } : null),
            }}
          >
            <RNText numberOfLines={1} style={{ color: active ? t.fg : t.fgSubtle, fontSize: font.sm, fontWeight: active ? "600" : "500" }}>{o.label}</RNText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function SearchField(props: TextInputProps) {
  const t = useTheme();
  return (
    <View style={{ height: 44, borderRadius: radius.md, backgroundColor: t.surfaceHover, flexDirection: "row", alignItems: "center", paddingHorizontal: space(3), gap: space(2) }}>
      <SearchGlyph />
      <TextInput
        placeholderTextColor={t.fgFaint}
        autoCapitalize="none"
        autoCorrect={false}
        clearButtonMode="while-editing"
        selectionColor={t.accent}
        {...props}
        placeholder={tr(props.placeholder ?? "Cari…")}
        style={{ flex: 1, color: t.fg, fontSize: font.md, paddingVertical: 0 }}
      />
    </View>
  );
}

function SearchGlyph() {
  const t = useTheme();
  return <Search size={17} color={t.fgFaint} />;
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
      selectionColor={t.accent}
      {...props}
      placeholder={props.placeholder ? tr(props.placeholder) : undefined}
      style={[{ minHeight: 160, borderRadius: radius.md, backgroundColor: t.field, borderColor: t.fieldLine, borderWidth: 1, padding: space(3.5), color: t.fg, fontSize: font.sm, fontFamily: "monospace", lineHeight: 20 }, props.style]}
    />
  );
}

/** Read-only monospace block. */
export function Mono({ text, maxLines }: { text: string; maxLines?: number }) {
  const t = useTheme();
  return (
    <View style={{ backgroundColor: t.surfaceHover, borderRadius: radius.md, padding: space(3.5) }}>
      <RNText selectable style={{ color: t.fgMuted, fontSize: font.xs, fontFamily: "monospace", lineHeight: 18 }} numberOfLines={maxLines}>{text}</RNText>
    </View>
  );
}

export function SectionTitle({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <Row style={{ justifyContent: "space-between", marginTop: space(3), marginBottom: -space(1), paddingHorizontal: space(1), minHeight: 28 }}>
      <Text size="xs" tone="subtle" weight="600" style={{ textTransform: "uppercase", letterSpacing: 0.6 }}>{title}</Text>
      {action}
    </Row>
  );
}

/** Large page title with optional subtitle, used at the top of screens without a native header. */
export function PageTitle({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <Row style={{ justifyContent: "space-between", alignItems: "flex-end", marginBottom: space(1) }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text size="title" weight="700">{title}</Text>
        {subtitle ? <Text size="sm" tone="subtle">{subtitle}</Text> : null}
      </View>
      {right}
    </Row>
  );
}

/** Compact metric tile: icon, big value, label. */
export function StatTile({ label, value, icon, tone = "default", onPress }: { label: string; value: string; icon: ReactNode; tone?: "default" | "accent" | "success" | "warning" | "danger" | "info"; onPress?: () => void }) {
  return (
    <Card onPress={onPress} style={{ flex: 1, minWidth: 150, gap: space(3) }}>
      <IconTile tone={tone}>{icon}</IconTile>
      <View style={{ gap: 2 }}>
        <Text size="xl" weight="700">{value}</Text>
        <Text size="xs" tone="subtle">{label}</Text>
      </View>
    </Card>
  );
}
