/** Floating tab bar and large-title header for the main tabs. */
import { router, type Tabs } from "expo-router";
import type { ComponentProps } from "react";
import { ChevronDown, ChevronLeft } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { RNText } from "../i18n/text";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "../session/SessionProvider";
import { elevation, font, radius, space, useTheme } from "../theme";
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
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space(2), height: 36, paddingLeft: space(3), paddingRight: space(2.5), borderRadius: radius.pill, backgroundColor: pressed ? t.surfaceActive : t.surfaceHover })}
    >
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: activeInstance ? t.success : t.fgFaint }} />
      <RNText numberOfLines={1} style={{ color: t.fg, fontSize: font.sm, fontWeight: "600", maxWidth: 160 }}>{activeInstance?.name ?? "Pilih instance"}</RNText>
      <ChevronDown size={15} color={t.fgSubtle} />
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
    <View style={{ paddingTop: insets.top + space(3), paddingBottom: space(3), paddingHorizontal: space(5), backgroundColor: t.surface, flexDirection: "row", alignItems: "center", gap: space(3) }}>
      {FULL_SCREEN_TABS.has(route.name) ? (
        <Pressable accessibilityLabel="Kembali ke Overview" onPress={() => router.navigate("/")} hitSlop={8} style={({ pressed }) => ({ width: 38, height: 38, marginLeft: -space(2), marginRight: -space(1), borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? t.surfaceHover : "transparent" })}>
          <ChevronLeft size={26} color={t.accent} />
        </Pressable>
      ) : null}
      <Text size="title" weight="700" numberOfLines={1} style={{ flex: 1 }}>{title}</Text>
      <InstanceChip />
      <NotificationBell />
    </View>
  );
}

export function FloatingTabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  // Editor, Terminal and Files are full screen; they have their own way back.
  if (FULL_SCREEN_TABS.has(state.routes[state.index]?.name ?? "")) return null;
  return (
    <View style={{ backgroundColor: t.surface, paddingHorizontal: space(3), paddingTop: space(1.5), paddingBottom: Math.max(insets.bottom, space(2)) + space(1) }}>
      <View style={{ flexDirection: "row", height: 64, borderRadius: radius.xl, backgroundColor: t.surfaceRaised, borderColor: t.line, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: space(1.5), alignItems: "center", ...elevation(t, 2) }}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const focused = state.index === index;
          const label = typeof options.tabBarLabel === "string" ? options.tabBarLabel : options.title ?? route.name;
          const color = focused ? t.accent : t.fgSubtle;
          const badge = options.tabBarBadge;
          const onPress = () => {
            const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigateToTab(route.key);
          };
          return (
            <Pressable key={route.key} onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={label} style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 3, height: "100%" }}>
              <View style={{ width: 44, height: 28, alignItems: "center", justifyContent: "center" }}>
                {options.tabBarIcon?.({ focused, color, size: 21 })}
                {badge !== undefined ? (
                  <View style={{ position: "absolute", top: -4, right: 0, minWidth: 18, height: 18, paddingHorizontal: 5, borderRadius: 9, backgroundColor: t.danger, alignItems: "center", justifyContent: "center", borderColor: t.surfaceRaised, borderWidth: 2 }}>
                    <RNText style={{ color: "#fff", fontSize: 10, fontWeight: "700" }}>{String(badge)}</RNText>
                  </View>
                ) : null}
              </View>
              <RNText numberOfLines={1} style={{ color, fontSize: 11, fontWeight: focused ? "700" : "500" }}>{label}</RNText>
              <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: focused ? t.accent : "transparent", marginTop: 1 }} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
