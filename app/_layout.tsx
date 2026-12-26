import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { SessionProvider, useSession } from "../src/session/SessionProvider";
import { ThemeProvider, useTheme } from "../src/theme";
import { Loading } from "../src/ui";

const TITLES: Record<string, string> = {
  logs: "Logs",
  tools: "Tools",
  "upstream/index": "Upstream MCP",
  "upstream/form": "Server upstream",
  "upstream/[id]": "Upstream",
  "tool/[name]": "Tool",
  "credentials/index": "Akun browser",
  "credentials/form": "Akun browser",
  "projects/index": "Proyek",
  "projects/[id]": "Proyek",
  "skills/index": "Skill",
  "skills/[name]": "Skill",
  tunnels: "Tunnels",
  processes: "Processes",
  editor: "File",
  favorites: "Favorites",
  code: "Editor",
  profile: "Profil",
};

function RootStack() {
  const { phase } = useSession();
  const t = useTheme();
  if (phase === "loading") return <Loading />;
  const header = { headerShown: true, headerStyle: { backgroundColor: t.canvas }, headerShadowVisible: false, headerTintColor: t.fg, headerTitleStyle: { fontWeight: "600" as const } };
  const modal = { ...header, presentation: "modal" as const, headerStyle: { backgroundColor: t.surfaceRaised } };
  return (
    <>
      <StatusBar style={t.dark ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.surface } }}>
        <Stack.Protected guard={phase === "ready"}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="instances" options={{ ...modal, title: "Instance" }} />
          <Stack.Screen name="instance-form" options={{ ...modal, title: "Instance" }} />
          <Stack.Screen name="remote-viewer" options={{ headerShown: false, animation: "fade", orientation: "all" }} />
          {Object.entries(TITLES).map(([name, title]) => (
            <Stack.Screen key={name} name={name} options={{ ...header, title }} />
          ))}
        </Stack.Protected>
        <Stack.Protected guard={phase === "locked"}>
          <Stack.Screen name="lock" />
        </Stack.Protected>
        <Stack.Protected guard={phase === "setup"}>
          <Stack.Screen name="setup" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <SessionProvider>
          <RootStack />
        </SessionProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
