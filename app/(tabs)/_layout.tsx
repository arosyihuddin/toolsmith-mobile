import { Tabs } from "expo-router";
import { Code2, Ellipsis, Folder, LayoutDashboard, MonitorSmartphone, SquareTerminal } from "lucide-react-native";
import { useApprovals } from "../../src/approvals/ApprovalsProvider";
import { useTheme } from "../../src/theme";
import { FloatingTabBar, LargeHeader } from "../../src/ui/TabChrome";

export default function TabsLayout() {
  const t = useTheme();
  const { pending } = useApprovals();
  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        header: (props) => <LargeHeader {...props} />,
        sceneStyle: { backgroundColor: t.surface },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Overview", tabBarBadge: pending.length || undefined, tabBarIcon: ({ color, size }) => <LayoutDashboard color={color} size={size} /> }} />
      <Tabs.Screen name="code" options={{ title: "Editor", headerShown: false, tabBarIcon: ({ color, size }) => <Code2 color={color} size={size} /> }} />
      <Tabs.Screen name="remote-desktop" options={{ title: "Remote Desktop", tabBarLabel: "Remote", tabBarIcon: ({ color, size }) => <MonitorSmartphone color={color} size={size} /> }} />
      <Tabs.Screen name="terminal" options={{ title: "Terminal", headerShown: false, tabBarIcon: ({ color, size }) => <SquareTerminal color={color} size={size} /> }} />
      <Tabs.Screen name="files" options={{ title: "Files", tabBarIcon: ({ color, size }) => <Folder color={color} size={size} /> }} />
      <Tabs.Screen name="more" options={{ title: "Lainnya", tabBarIcon: ({ color, size }) => <Ellipsis color={color} size={size} /> }} />
    </Tabs>
  );
}
