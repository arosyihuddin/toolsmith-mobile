/**
 * UI primitives in the iOS style (Settings, Mail), on iPhone and Android:
 * grey grouped pages with white rounded groups, 44 pt rows with inset
 * separators and disclosure chevrons, filled and gray buttons, the iOS type
 * scale, and the system font (Inter on Android).
 */
import { ChevronRight, Inbox, Search } from "lucide-react-native";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Animated, Easing, Pressable, ScrollView, StyleSheet, Switch as RNSwitch, TextInput, View, type SwitchProps, type RefreshControlProps, type StyleProp, type TextInputProps, type TextProps, type ViewStyle } from "react-native";
import { RNText } from "../i18n/text";
import { fontFamilyFor, fonts, font, radius, space, useTheme } from "../theme";
import { tr } from "../i18n";

type Tone = "default" | "muted" | "subtle" | "faint" | "danger" | "success" | "warning" | "accent";

/** iOS switch: systemGreen track and a white thumb, on Android too. */
export function Switch({ trackColor, thumbColor, ...rest }: SwitchProps) {
  const t = useTheme();
  const off = t.dark ? "rgb(57,57,61)" : "rgb(233,233,234)";
  return <RNSwitch trackColor={{ false: off, true: t.success, ...trackColor }} thumbColor={thumbColor ?? "#fff"} ios_backgroundColor={off} {...rest} />;
}

/** Line heights and tracking of the iOS text styles. */
const LINE: Partial<Record<keyof typeof font, number>> = { xs: 16, sm: 18, sub: 20, md: 22, lg: 25, xl: 28, title: 41 };
const TRACKING: Partial<Record<keyof typeof font, number>> = { xs: 0, sm: -0.08, sub: -0.24, md: -0.41, lg: 0.38, xl: 0.35, title: 0.37 };

export function Text({ tone = "default", size = "md", weight, style, ...rest }: TextProps & { tone?: Tone; size?: keyof typeof font; weight?: "400" | "500" | "600" | "700" }) {
  const t = useTheme();
  const color = { default: t.fg, muted: t.fgMuted, subtle: t.fgSubtle, faint: t.fgFaint, danger: t.danger, success: t.success, warning: t.warning, accent: t.accent }[tone];
  return <RNText {...rest} style={[{ color, fontSize: font[size], fontWeight: weight, lineHeight: LINE[size], letterSpacing: TRACKING[size] }, style]} />;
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
      contentInsetAdjustmentBehavior="automatic"
    >
      {children}
    </ScrollView>
  );
}

/** A rounded group on the grey page (iOS inset grouped). Rows inside run edge to edge. */
export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const t = useTheme();
  const base: ViewStyle = { backgroundColor: t.surfaceRaised, borderRadius: radius.md, padding: space(4), gap: space(2.5), overflow: "hidden" };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [base, pressed && { backgroundColor: t.surfaceHover }, style]}>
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
  // iOS: filled (primary), gray with tinted label (secondary), tinted red (danger), plain (ghost).
  const bg = { primary: t.accent, secondary: t.button, danger: t.dangerTint, ghost: "transparent" }[variant];
  const fg = { primary: t.accentFg, secondary: t.accent, danger: t.danger, ghost: t.accent }[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => ({
        height: size === "sm" ? 34 : 50,
        paddingHorizontal: size === "sm" ? space(3.5) : space(5),
        borderRadius: size === "sm" ? radius.sm : radius.lg,
        backgroundColor: bg,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: space(2),
        opacity: disabled ? 0.4 : pressed ? 0.7 : 1,
      })}
    >
      {loading ? <ActivityIndicator color={fg} size="small" /> : icon}
      <RNText style={{ color: fg, fontSize: size === "sm" ? font.sub : font.md, fontWeight: "600", letterSpacing: size === "sm" ? -0.24 : -0.41 }}>{title}</RNText>
    </Pressable>
  );
}

export function Field({ label, hint, ...props }: TextInputProps & { label: string; hint?: string }) {
  return (
    <View style={{ gap: space(1.5) }}>
      <RNTextLabel>{label}</RNTextLabel>
      <FocusInput {...props} style={{ height: 44, paddingHorizontal: space(4), fontSize: font.md }} />
      {hint ? <Text size="sm" tone="subtle" style={{ paddingHorizontal: space(4) }}>{hint}</Text> : null}
    </View>
  );
}

/** Footnote label above a field or group, as in iOS forms. */
function RNTextLabel({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <RNText style={{ color: t.fgSubtle, fontSize: font.sm, lineHeight: 18, letterSpacing: -0.08, textTransform: "uppercase", paddingHorizontal: space(4) }}>{children}</RNText>;
}

/** Text input on the card colour with an accent outline while focused. */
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
        cursorColor={t.accent}
        {...props}
        placeholder={placeholder ? tr(placeholder) : placeholder}
        onFocus={(e) => { setFocused(true); onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); onBlur?.(e); }}
        style={[{ color: t.fg, fontFamily: fontFamilyFor("400"), letterSpacing: -0.41 }, style]}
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
    <View style={{ backgroundColor: bg, borderRadius: radius.pill, paddingHorizontal: space(2), paddingVertical: 2, alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 5 }}>
      {dot ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: fg }} /> : null}
      <RNText style={{ color: fg, fontSize: font.xs, lineHeight: 16, fontWeight: "600" }}>{label}</RNText>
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
    <View style={{ backgroundColor: bg, borderRadius: radius.md, paddingVertical: space(3), paddingHorizontal: space(4) }}>
      <RNText style={{ color: fg, fontSize: font.sub, lineHeight: 20, letterSpacing: -0.24 }}>{text}</RNText>
    </View>
  );
}

/** Rounded square holding an icon: the leading element of rows, like the icons in iOS Settings. */
export function IconTile({ children, tone = "default", size = 30 }: { children: ReactNode; tone?: "default" | "accent" | "success" | "warning" | "danger" | "info"; size?: number }) {
  const t = useTheme();
  const bg = { default: t.surfaceHover, accent: t.accentTint, success: t.successTint, warning: t.warningTint, danger: t.dangerTint, info: t.infoTint }[tone];
  return <View style={{ width: size, height: size, borderRadius: Math.round(size * 0.24), backgroundColor: bg, alignItems: "center", justifyContent: "center" }}>{children}</View>;
}

export function EmptyState({ title, body, icon }: { title: string; body?: string; icon?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ alignItems: "center", paddingVertical: space(12), paddingHorizontal: space(6), gap: space(2) }}>
      {icon ?? <Inbox size={44} color={t.fgFaint} strokeWidth={1.4} />}
      <Text weight="600" size="lg" style={{ marginTop: space(2), textAlign: "center" }}>{title}</Text>
      {body ? <Text size="sub" tone="subtle" style={{ textAlign: "center", maxWidth: 420 }}>{body}</Text> : null}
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

/** Grouped skeleton list shown while a screen loads. */
export function SkeletonList({ rows = 5 }: { rows?: number }) {
  return (
    <Card style={{ paddingVertical: space(1) }}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: space(3), paddingVertical: space(2) }}>
          <Skeleton width={30} height={30} radius={7} />
          <View style={{ flex: 1, gap: space(1.5) }}>
            <Skeleton width="55%" height={14} />
            <Skeleton width="80%" height={11} />
          </View>
        </View>
      ))}
    </Card>
  );
}

/** Plain skeleton lines, e.g. for file lists. `color` overrides the bar colour (editor themes). */
export function SkeletonRows({ rows = 6, color, indent = 0 }: { rows?: number; color?: string; indent?: number }) {
  const widths = ["62%", "48%", "71%", "40%", "56%", "66%", "44%", "52%"] as const;
  return (
    <View style={{ gap: space(2.5), paddingVertical: space(2), paddingHorizontal: space(3) + indent }}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: space(2) }}>
          <Skeleton width={14} height={14} radius={3} style={color ? { backgroundColor: color } : undefined} />
          <Skeleton width={widths[i % widths.length]} height={11} style={color ? { backgroundColor: color } : undefined} />
        </View>
      ))}
    </View>
  );
}

/** Whole-page skeleton shown while a screen loads its first data. */
export function Loading() {
  const t = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: t.surface, padding: space(4), gap: space(4) }}>
      <View style={{ gap: space(2) }}>
        <Skeleton width="50%" height={22} />
        <Skeleton width="72%" height={12} />
      </View>
      <Skeleton height={32} radius={radius.sm} />
      <Card style={{ gap: space(3) }}>
        <Skeleton width="35%" height={14} />
        <Skeleton height={11} />
        <Skeleton width="88%" height={11} />
        <Skeleton width="64%" height={11} />
      </Card>
      <SkeletonList rows={4} />
    </View>
  );
}

/**
 * A row of a grouped list: optional leading icon, title, subtitle, trailing
 * content. Tappable rows without trailing content get the iOS disclosure
 * chevron. The pressed highlight runs edge to edge of the group, and the
 * separator is inset to the text, as in iOS.
 */
export function ListRow({ title, subtitle, trailing, onPress, onLongPress, first, icon }: { title: string; subtitle?: string; trailing?: ReactNode; onPress?: () => void; onLongPress?: () => void; first?: boolean; icon?: ReactNode }) {
  const t = useTheme();
  const tappable = Boolean(onPress || onLongPress);
  const textStart = icon ? space(4) + 30 + space(3) : space(4);
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={!tappable}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: space(3),
        minHeight: subtitle ? 58 : 44,
        paddingVertical: space(2.5),
        marginHorizontal: -space(4),
        paddingHorizontal: space(4),
        backgroundColor: pressed ? t.surfaceHover : "transparent",
      })}
    >
      {icon}
      <View style={{ flex: 1, gap: 1 }}>
        <RNText style={{ color: t.fg, fontSize: font.md, lineHeight: 22, letterSpacing: -0.41 }} numberOfLines={1}>{title}</RNText>
        {subtitle ? <RNText style={{ color: t.fgSubtle, fontSize: font.sub, lineHeight: 20, letterSpacing: -0.24 }} numberOfLines={2}>{subtitle}</RNText> : null}
      </View>
      {trailing}
      {trailing === undefined && onPress ? <ChevronRight size={18} color={t.fgFaint} strokeWidth={2.4} style={{ marginRight: -space(1) }} /> : null}
      {!first ? <View pointerEvents="none" style={{ position: "absolute", top: 0, left: textStart, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: t.line }} /> : null}
    </Pressable>
  );
}

/** iOS segmented control: a grey track with a raised selected segment (wraps when crowded). */
export function Segmented<T extends string>({ options, value, onChange, disabled }: { options: { value: T; label: string }[]; value: T | null; onChange: (v: T) => void; disabled?: boolean }) {
  const t = useTheme();
  const many = options.length > 4;
  return (
    <View style={{ flexDirection: "row", flexWrap: many ? "wrap" : "nowrap", gap: 2, padding: 2, borderRadius: radius.sm + 1, backgroundColor: t.button, opacity: disabled ? 0.5 : 1, alignSelf: "stretch" }}>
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
              justifyContent: "center",
              minHeight: 30,
              paddingHorizontal: space(3),
              paddingVertical: space(1),
              borderRadius: radius.sm - 1,
              backgroundColor: active ? t.segment : "transparent",
              ...(active ? { shadowColor: "#000", shadowOpacity: t.dark ? 0.3 : 0.12, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 2 } : null),
            }}
          >
            <RNText numberOfLines={1} style={{ color: t.fg, fontSize: font.sm, lineHeight: 18, letterSpacing: -0.08, fontWeight: active ? "600" : "500" }}>{o.label}</RNText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** iOS search bar. */
export function SearchField(props: TextInputProps) {
  const t = useTheme();
  return (
    <View style={{ height: 36, borderRadius: radius.md, backgroundColor: t.button, flexDirection: "row", alignItems: "center", paddingHorizontal: space(2), gap: space(1.5) }}>
      <SearchGlyph />
      <TextInput
        placeholderTextColor={t.fgSubtle}
        autoCapitalize="none"
        autoCorrect={false}
        clearButtonMode="while-editing"
        selectionColor={t.accent}
        cursorColor={t.accent}
        {...props}
        placeholder={tr(props.placeholder ?? "Cari")}
        style={{ flex: 1, color: t.fg, fontSize: font.md, letterSpacing: -0.41, paddingVertical: 0, fontFamily: fontFamilyFor("400") }}
      />
    </View>
  );
}

function SearchGlyph() {
  const t = useTheme();
  return <Search size={16} color={t.fgSubtle} strokeWidth={2.4} />;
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
      cursorColor={t.accent}
      {...props}
      placeholder={props.placeholder ? tr(props.placeholder) : undefined}
      style={[{ minHeight: 160, borderRadius: radius.md, backgroundColor: t.field, padding: space(3.5), color: t.fg, fontSize: font.sm, fontFamily: fonts.mono, lineHeight: 20 }, props.style]}
    />
  );
}

/** Read-only monospace block. */
export function Mono({ text, maxLines }: { text: string; maxLines?: number }) {
  const t = useTheme();
  return (
    <View style={{ backgroundColor: t.surfaceHover, borderRadius: radius.md, padding: space(3.5) }}>
      <RNText selectable style={{ color: t.fgMuted, fontSize: font.xs, fontFamily: fonts.mono, lineHeight: 18 }} numberOfLines={maxLines}>{text}</RNText>
    </View>
  );
}

/** Section header of a grouped list: footnote caps in grey, aligned with the row text. */
export function SectionTitle({ title, action }: { title: string; action?: ReactNode }) {
  const t = useTheme();
  return (
    <Row style={{ justifyContent: "space-between", marginTop: space(4), marginBottom: -space(1.5), paddingHorizontal: space(4), minHeight: 26 }}>
      <RNText style={{ color: t.fgSubtle, fontSize: font.sm, lineHeight: 18, letterSpacing: -0.08, textTransform: "uppercase" }}>{title}</RNText>
      {action}
    </Row>
  );
}

/** iOS large title with optional subtitle, for screens without a native header. */
export function PageTitle({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <Row style={{ justifyContent: "space-between", alignItems: "flex-end", marginBottom: space(1) }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text size="title" weight="700">{title}</Text>
        {subtitle ? <Text size="sub" tone="subtle">{subtitle}</Text> : null}
      </View>
      {right}
    </Row>
  );
}

/** Compact metric tile: icon, big value, label (like the tiles in iOS Health and Fitness). */
export function StatTile({ label, value, icon, tone = "default", onPress }: { label: string; value: string; icon: ReactNode; tone?: "default" | "accent" | "success" | "warning" | "danger" | "info"; onPress?: () => void }) {
  return (
    <Card onPress={onPress} style={{ flex: 1, minWidth: 150, gap: space(3) }}>
      <IconTile tone={tone}>{icon}</IconTile>
      <View style={{ gap: 1 }}>
        <Text size="xl" weight="700">{value}</Text>
        <Text size="sm" tone="subtle">{label}</Text>
      </View>
    </Card>
  );
}
