import { ApprovalWatcherSync } from "../src/approvals/BackgroundApprovals";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { SessionProvider, useSession } from "../src/session/SessionProvider";
import { ThemeProvider, useTheme } from "../src/theme";
import { ApprovalsProvider } from "../src/approvals/ApprovalsProvider";
import { GlobalApprovalModal } from "../src/approvals/ApprovalViews";
import { Loading } from "../src/ui";
import { I18nProvider, tr } from "../src/i18n";
import { ConsoleModeProvider } from "../src/session/ConsoleMode";
import { FullscreenProvider, useFullscreen } from "../src/ui/fullscreen";

const TITLES: Record<string, string> = {
  about: "Tentang",
  "server/services": "Services",
  "server/service": "Service",
  "server/logs": "Log server",
  "server/resources": "Resources",
  "server/ports": "Port",
  "server/history": "Riwayat aksi",
  "server/settings": "Aksi server",
  approvals: "Approvals",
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
  profile: "Profil",
};

function RootStack() {
  const { phase } = useSession();
  const t = useTheme();
  const { fullscreen } = useFullscreen();
  if (phase === "loading") return <Loading />;
  const header = { headerShown: true, headerStyle: { backgroundColor: t.surface }, headerShadowVisible: false, headerTintColor: t.fg, headerTitleStyle: { fontWeight: "600" as const, fontSize: 17 }, headerBackButtonDisplayMode: "minimal" as const };
  const modal = { ...header, presentation: "modal" as const, headerStyle: { backgroundColor: t.surfaceRaised } };
  return (
    <>
      <StatusBar style={t.dark ? "light" : "dark"} hidden={fullscreen} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.surface } }}>
        <Stack.Protected guard={phase === "ready"}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="instances" options={{ ...modal, title: tr("Instance") }} />
          <Stack.Screen name="instance-form" options={{ ...modal, title: tr("Instance") }} />
          <Stack.Screen name="remote-viewer" options={{ headerShown: false, animation: "fade", orientation: "all" }} />
          {Object.entries(TITLES).map(([name, title]) => (
            <Stack.Screen key={name} name={name} options={{ ...header, title: tr(title) }} />
          ))}
        </Stack.Protected>
        <Stack.Protected guard={phase === "locked"}>
          <Stack.Screen name="lock" />
        </Stack.Protected>
        <Stack.Protected guard={phase === "setup"}>
          <Stack.Screen name="setup" />
        </Stack.Protected>
      </Stack>
      {phase === "ready" ? <GlobalApprovalModal /> : null}
      {phase === "ready" ? <ApprovalWatcherSync /> : null}
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <FullscreenProvider>
      <ThemeProvider>
        <SessionProvider>
          <ApprovalsProvider>
            <I18nProvider>
              <ConsoleModeProvider>
                <RootStack />
              </ConsoleModeProvider>
            </I18nProvider>
          </ApprovalsProvider>
        </SessionProvider>
      </ThemeProvider>
      </FullscreenProvider>
    </SafeAreaProvider>
  );
}
