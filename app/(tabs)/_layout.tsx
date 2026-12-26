import { router, Tabs } from "expo-router";
import { ChevronDown, Ellipsis, Folder, LayoutDashboard, MonitorSmartphone, ShieldCheck, Terminal } from "lucide-react-native";
import { Pressable } from "react-native";
import { useResource } from "../../src/hooks/useResource";
import { useSession } from "../../src/session/SessionProvider";
import { approvalsApi } from "../../src/shared/api";
import { space, useTheme } from "../../src/theme";
import { Text } from "../../src/ui";

function InstanceButton() {
  const t = useTheme();
  const { activeInstance } = useSession();
  return (
    <Pressable onPress={() => router.push("/instances")} style={{ flexDirection: "row", alignItems: "center", gap: space(1), paddingHorizontal: space(4) }}>
      <Text size="sm" tone="muted" weight="500" numberOfLines={1} style={{ maxWidth: 160 }}>{activeInstance?.name ?? "Pilih instance"}</Text>
      <ChevronDown size={16} color={t.fgSubtle} />
    </Pressable>
  );
}

export default function TabsLayout() {
  const t = useTheme();
  const { instanceId } = useSession();
  const pending = useResource(async () => (await approvalsApi.list()).filter((a) => a.status === "pending").length, [instanceId], { intervalMs: 10000 });
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: t.canvas },
        headerShadowVisible: false,
        headerTintColor: t.fg,
        headerTitleStyle: { fontWeight: "600" },
        headerRight: () => <InstanceButton />,
        tabBarStyle: { backgroundColor: t.canvas, borderTopColor: t.line },
        tabBarActiveTintColor: t.fg,
        tabBarInactiveTintColor: t.fgFaint,
        sceneStyle: { backgroundColor: t.surface },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Overview", tabBarIcon: ({ color, size }) => <LayoutDashboard color={color} size={size} /> }} />
      <Tabs.Screen name="approvals" options={{ title: "Approvals", tabBarBadge: pending.data ? pending.data : undefined, tabBarIcon: ({ color, size }) => <ShieldCheck color={color} size={size} /> }} />
      <Tabs.Screen name="remote-desktop" options={{ title: "Remote Desktop", tabBarIcon: ({ color, size }) => <MonitorSmartphone color={color} size={size} /> }} />
      <Tabs.Screen name="terminal" options={{ title: "Terminal", tabBarIcon: ({ color, size }) => <Terminal color={color} size={size} /> }} />
      <Tabs.Screen name="files" options={{ title: "Files", tabBarIcon: ({ color, size }) => <Folder color={color} size={size} /> }} />
      <Tabs.Screen name="more" options={{ title: "Lainnya", tabBarIcon: ({ color, size }) => <Ellipsis color={color} size={size} /> }} />
    </Tabs>
  );
}
