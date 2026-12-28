/** iOS tab bar and large-title header for the main tabs. */
import { router, type Tabs } from "expo-router";
import type { ComponentProps } from "react";
import { ChevronDown, ChevronLeft } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { RNText } from "../i18n/text";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "../session/SessionProvider";
import { font, radius, space, useTheme } from "../theme";
import { NotificationBell } from "../approvals/ApprovalViews";
import { Text } from "./index";

// Prop types of the tab navigator's custom bar and header, taken from <Tabs>.
type TabsProps = ComponentProps<typeof Tabs>;
type BottomTabBarProps = Parameters<NonNullable<TabsProps["tabBar"]>>[0];
type BottomTabHeaderProps = Parameters<NonNullable<NonNullable<Exclude<TabsProps["screenOptions"], (...args: never[]) => unknown>>["header"]>>[0];

export function InstanceChip() {
  const t = useTheme();
  const { activeInstance } = useSession();
  return (
    <Pressable
      onPress={() => router.push("/instances")}
      accessibilityLabel="Pilih instance"
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space(1.5), height: 32, paddingLeft: space(3), paddingRight: space(2), borderRadius: radius.pill, backgroundColor: t.button, opacity: pressed ? 0.6 : 1 })}
    >
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: activeInstance ? t.success : t.fgFaint }} />
      <RNText numberOfLines={1} style={{ color: t.accent, fontSize: font.sub, letterSpacing: -0.24, fontWeight: "600", maxWidth: 150 }}>{activeInstance?.name ?? "Pilih instance"}</RNText>
      <ChevronDown size={14} color={t.accent} strokeWidth={2.4} />
    </Pressable>
  );
}

/** Tabs that hide the bottom bar; they get a back button instead. */
const FULL_SCREEN_TABS = new Set(["code", "terminal", "files"]);

export function LargeHeader({ options, route }: BottomTabHeaderProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const title = typeof options.title === "string" ? options.title : route.name;
  return (
    <View style={{ paddingTop: insets.top + space(1), paddingBottom: space(2), paddingHorizontal: space(4), backgroundColor: t.surface }}>
      {/* iOS: a compact toolbar row, then the large title on its own line. */}
      <View style={{ height: 44, flexDirection: "row", alignItems: "center", gap: space(2.5) }}>
        {FULL_SCREEN_TABS.has(route.name) ? (
          <Pressable accessibilityLabel="Kembali ke Overview" onPress={() => router.navigate("/")} hitSlop={8} style={({ pressed }) => ({ height: 44, marginLeft: -space(2), alignItems: "center", justifyContent: "center", opacity: pressed ? 0.5 : 1 })}>
            <ChevronLeft size={30} color={t.accent} strokeWidth={2.2} />
          </Pressable>
        ) : null}
        <View style={{ flex: 1 }} />
        <InstanceChip />
        <NotificationBell />
      </View>
      <Text size="title" weight="700" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{title}</Text>
    </View>
  );
}

/** iOS tab bar: full width, translucent, hairline on top, tinted selected item. */
export function FloatingTabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  // Editor, Terminal and Files are full screen; they have their own way back.
  if (FULL_SCREEN_TABS.has(state.routes[state.index]?.name ?? "")) return null;
  return (
    <View style={{ backgroundColor: t.chrome, borderTopColor: t.line, borderTopWidth: StyleSheet.hairlineWidth, paddingBottom: Math.max(insets.bottom, space(1.5)) }}>
      <View style={{ flexDirection: "row", height: 50, alignItems: "center" }}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          // A tab hidden with tabBarItemStyle { display: "none" } (Server Mode hides Remote).
          if ((StyleSheet.flatten(options.tabBarItemStyle) as { display?: string } | undefined)?.display === "none") return null;
          const focused = state.index === index;
          const label = typeof options.tabBarLabel === "string" ? options.tabBarLabel : options.title ?? route.name;
          const color = focused ? t.accent : t.fgSubtle;
          const badge = options.tabBarBadge;
          const onPress = () => {
            const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigateToTab(route.key);
          };
          return (
            <Pressable key={route.key} onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={label} style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 2, height: "100%", paddingTop: space(1) }}>
              <View style={{ width: 40, height: 26, alignItems: "center", justifyContent: "center" }}>
                {options.tabBarIcon?.({ focused, color, size: 24 })}
                {badge !== undefined ? (
                  <View style={{ position: "absolute", top: -3, right: 0, minWidth: 18, height: 18, paddingHorizontal: 5, borderRadius: 9, backgroundColor: t.danger, alignItems: "center", justifyContent: "center" }}>
                    <RNText style={{ color: "#fff", fontSize: 12, lineHeight: 16, fontWeight: "500" }}>{String(badge)}</RNText>
                  </View>
                ) : null}
              </View>
              <RNText numberOfLines={1} style={{ color, fontSize: 10, lineHeight: 12, letterSpacing: 0.1, fontWeight: "500" }}>{label}</RNText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
