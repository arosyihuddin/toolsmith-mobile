import { router, type Href } from "expo-router";
import { Activity, ChevronRight, Code2, FolderGit2, KeyRound, Network, Plug, ScrollText, Server, Sparkles, Star, UserRound, Wrench } from "lucide-react-native";
import { Alert, Switch } from "react-native";
import { useResource } from "../../src/hooks/useResource";
import { useSession } from "../../src/session/SessionProvider";
import { profileApi } from "../../src/shared/api";
import { errorMessage } from "../../src/shared/http";
import { useTheme } from "../../src/theme";
import { Card, ListRow, Screen, SectionTitle, Text } from "../../src/ui";

type Item = { title: string; href: Href; icon: typeof Plug };

const SECTIONS: { title: string; items: Item[] }[] = [
  { title: "MCP", items: [
    { title: "Tools", href: "/tools", icon: Wrench },
    { title: "Upstream MCP", href: "/upstream", icon: Plug },
    { title: "Akun browser", href: "/credentials", icon: KeyRound },
    { title: "Logs", href: "/logs", icon: ScrollText },
  ] },
  { title: "Workspace", items: [
    { title: "Editor", href: "/code", icon: Code2 },
    { title: "Favorites", href: "/favorites", icon: Star },
    { title: "Proyek", href: "/projects", icon: FolderGit2 },
    { title: "Skill", href: "/skills", icon: Sparkles },
  ] },
  { title: "Sistem", items: [
    { title: "Tunnels", href: "/tunnels", icon: Network },
    { title: "Processes", href: "/processes", icon: Activity },
  ] },
];

export default function MoreScreen() {
  const t = useTheme();
  const session = useSession();
  const profile = useResource(() => profileApi.get(), [session.instanceId]);

  const toggleBiometric = async (value: boolean) => {
    try { await session.setBiometric(value); } catch (e) { Alert.alert("Kunci biometrik", errorMessage(e, "Tidak bisa diaktifkan.")); }
  };

  return (
    <Screen>
      {SECTIONS.map((section) => (
        <Card key={section.title}>
          <Text size="xs" tone="subtle" weight="600">{section.title}</Text>
          {section.items.map(({ title, href, icon: Icon }, i) => (
            <ListRow key={title} first={i === 0} icon={<Icon size={20} color={t.fgMuted} />} title={title} onPress={() => router.push(href)} trailing={<ChevronRight size={16} color={t.fgFaint} />} />
          ))}
        </Card>
      ))}

      <SectionTitle title="Pengaturan" />
      <Card>
        <ListRow first icon={<UserRound size={20} color={t.fgMuted} />} title="Profil" subtitle={profile.data?.displayName} onPress={() => router.push("/profile")} trailing={<ChevronRight size={16} color={t.fgFaint} />} />
        <ListRow icon={<Server size={20} color={t.fgMuted} />} title="Instance" subtitle={session.activeInstance ? `${session.activeInstance.name} · ${session.activeInstance.baseUrl}` : undefined} onPress={() => router.push("/instances")} trailing={<ChevronRight size={16} color={t.fgFaint} />} />
        <ListRow title="Kunci biometrik" subtitle="Minta sidik jari / Face ID saat membuka app" trailing={<Switch value={session.biometric} onValueChange={(v) => void toggleBiometric(v)} />} />
      </Card>
    </Screen>
  );
}
