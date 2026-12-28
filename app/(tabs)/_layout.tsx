import { tr } from "../../src/i18n";
import { Tabs } from "expo-router";
import { Code2, Ellipsis, Folder, LayoutDashboard, MonitorSmartphone, SquareTerminal } from "lucide-react-native";
import { useApprovals } from "../../src/approvals/ApprovalsProvider";
import { useConsoleMode } from "../../src/session/ConsoleMode";
import { useTheme } from "../../src/theme";
import { FloatingTabBar, LargeHeader } from "../../src/ui/TabChrome";

export default function TabsLayout() {
  const t = useTheme();
  const { pending } = useApprovals();
  const { isServer } = useConsoleMode();
  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        header: (props) => <LargeHeader {...props} />,
        sceneStyle: { backgroundColor: t.surface },
      }}
    >
      <Tabs.Screen name="index" options={{ title: tr(isServer ? "Server" : "Overview"), tabBarBadge: pending.length || undefined, tabBarIcon: ({ color, size }) => <LayoutDashboard color={color} size={size} /> }} />
      <Tabs.Screen name="code" options={{ title: tr("Editor"), headerShown: false, tabBarIcon: ({ color, size }) => <Code2 color={color} size={size} /> }} />
      <Tabs.Screen name="remote-desktop" options={{ tabBarItemStyle: isServer ? { display: "none" } : undefined, title: tr("Remote Desktop"), tabBarLabel: tr("Remote"), tabBarIcon: ({ color, size }) => <MonitorSmartphone color={color} size={size} /> }} />
      <Tabs.Screen name="terminal" options={{ title: tr("Terminal"), headerShown: false, tabBarIcon: ({ color, size }) => <SquareTerminal color={color} size={size} /> }} />
      <Tabs.Screen name="files" options={{ title: tr("Files"), tabBarIcon: ({ color, size }) => <Folder color={color} size={size} /> }} />
      <Tabs.Screen name="more" options={{ title: tr("Lainnya"), tabBarIcon: ({ color, size }) => <Ellipsis color={color} size={size} /> }} />
    </Tabs>
  );
}
