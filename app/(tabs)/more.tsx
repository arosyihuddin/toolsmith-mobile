import Constants from "expo-constants";
import { router, type Href } from "expo-router";
import { Activity, BellRing, Expand, Info, Languages, ChevronRight, Fingerprint, ShieldCheck, FolderGit2, KeyRound, Network, Plug, ScrollText, Server, Sparkles, Star, Wrench } from "lucide-react-native";
import { Alert, Switch, View } from "react-native";
import { useState } from "react";
import { useI18n, type LangPref } from "../../src/i18n";
import { useFullscreen } from "../../src/ui/fullscreen";
import { useUpdateCheck } from "../../src/lib/updates";
import { approvalWatcher } from "../../modules/approval-watcher";
import { setBackgroundApprovals } from "../../src/approvals/BackgroundApprovals";
import { useResource } from "../../src/hooks/useResource";
import { useSession } from "../../src/session/SessionProvider";
import { profileApi } from "../../src/shared/api";
import { errorMessage } from "../../src/shared/http";
import { space, useTheme } from "../../src/theme";
import { Badge, Card, IconTile, ListRow, Row, Screen, Segmented, SectionTitle, Skeleton, Text } from "../../src/ui";

type Tone = "accent" | "success" | "warning" | "info" | "default";
type Item = { title: string; subtitle: string; href: Href; icon: typeof Plug; tone: Tone };

const SECTIONS: { title: string; items: Item[] }[] = [
  { title: "MCP", items: [
    { title: "Approvals", subtitle: "Permintaan dan riwayat persetujuan", href: "/approvals", icon: ShieldCheck, tone: "accent" },
    { title: "Tools", subtitle: "Exposure, izin, dan rule", href: "/tools", icon: Wrench, tone: "accent" },
    { title: "Upstream MCP", subtitle: "Server MCP lain", href: "/upstream", icon: Plug, tone: "accent" },
    { title: "Akun browser", subtitle: "Login otomatis lewat extension", href: "/credentials", icon: KeyRound, tone: "accent" },
    { title: "Logs", subtitle: "Riwayat tool call", href: "/logs", icon: ScrollText, tone: "accent" },
  ] },
  { title: "Workspace", items: [
    { title: "Favorites", subtitle: "Sematan, favorit, proyek terakhir", href: "/favorites", icon: Star, tone: "success" },
    { title: "Proyek", subtitle: "Konteks bersama untuk agent", href: "/projects", icon: FolderGit2, tone: "success" },
    { title: "Skill", subtitle: "Instruksi yang bisa dipakai agent", href: "/skills", icon: Sparkles, tone: "success" },
  ] },
  { title: "Sistem", items: [
    { title: "Tunnels", subtitle: "Cloudflare Quick Tunnel", href: "/tunnels", icon: Network, tone: "info" },
    { title: "Processes", subtitle: "Proses yang dijalankan Toolsmith", href: "/processes", icon: Activity, tone: "info" },
  ] },
];

export default function MoreScreen() {
  const t = useTheme();
  const session = useSession();
  const profile = useResource(() => profileApi.get(), [session.instanceId]);
  const toneColor = { accent: t.accent, success: t.success, warning: t.warning, info: t.info, default: t.fgMuted };
  const name = profile.data?.displayName ?? "";
  const initials = (name || "?").split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

  const i18n = useI18n();
  const screen = useFullscreen();
  const update = useUpdateCheck();
  const [bgApprovals, setBgApprovals] = useState(() => approvalWatcher.isEnabled());
  const toggleBgApprovals = async (value: boolean) => {
    setBgApprovals(value);
    try { setBgApprovals(await setBackgroundApprovals(value, session.activeInstance?.name ?? "Toolsmith")); }
    catch (e) { setBgApprovals(approvalWatcher.isEnabled()); Alert.alert("Notifikasi approval", errorMessage(e, "Tidak bisa diaktifkan.")); }
  };

  const toggleBiometric = async (value: boolean) => {
    try { await session.setBiometric(value); } catch (e) { Alert.alert("Kunci biometrik", errorMessage(e, "Tidak bisa diaktifkan.")); }
  };

  return (
    <Screen>
      <Card onPress={() => router.push("/profile")}>
        <Row style={{ gap: space(3) }}>
          <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: profile.data?.avatarColor ?? t.accent, alignItems: "center", justifyContent: "center" }}>
            <Text size="lg" weight="700" style={{ color: "#fff" }}>{initials}</Text>
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            {profile.data ? <Text size="lg" weight="600" numberOfLines={1}>{name}</Text> : <Skeleton width="45%" height={16} />}
            <Text size="sm" tone="subtle" numberOfLines={1}>{session.activeInstance ? `${session.activeInstance.name} · ${session.activeInstance.baseUrl}` : "Belum ada instance"}</Text>
          </View>
          <ChevronRight size={18} color={t.fgFaint} />
        </Row>
      </Card>

      {SECTIONS.map((section) => (
        <View key={section.title} style={{ gap: space(3) }}>
          <SectionTitle title={section.title} />
          <Card style={{ paddingVertical: space(2) }}>
            {section.items.map(({ title, subtitle, href, icon: Icon, tone }, i) => (
              <ListRow
                key={title}
                first={i === 0}
                icon={<IconTile tone={tone}><Icon size={18} color={toneColor[tone]} /></IconTile>}
                title={title}
                subtitle={subtitle}
                onPress={() => router.push(href)}
                trailing={<ChevronRight size={17} color={t.fgFaint} />}
              />
            ))}
          </Card>
        </View>
      ))}

      <SectionTitle title="Pengaturan" />
      <Card style={{ paddingVertical: space(2) }}>
        <ListRow first icon={<IconTile><Server size={18} color={t.fgMuted} /></IconTile>} title="Instance" subtitle="Tambah, ubah, atau ganti runtime" onPress={() => router.push("/instances")} trailing={<ChevronRight size={17} color={t.fgFaint} />} />
        <ListRow icon={<IconTile><Fingerprint size={18} color={t.fgMuted} /></IconTile>} title="Kunci biometrik" subtitle="Sidik jari / Face ID saat membuka app" trailing={<Switch value={session.biometric} onValueChange={(v) => void toggleBiometric(v)} trackColor={{ true: t.accent }} />} />
        <ListRow icon={<IconTile><Expand size={18} color={t.fgMuted} /></IconTile>} title="Layar penuh" subtitle="Sembunyikan status bar dan tombol navigasi HP" trailing={<Switch value={screen.fullscreen} onValueChange={screen.setFullscreen} trackColor={{ true: t.accent }} />} />
        <ListRow icon={<IconTile><Languages size={18} color={t.fgMuted} /></IconTile>} title="Bahasa" subtitle="Bahasa tampilan app" />
        <View style={{ paddingHorizontal: space(2), paddingBottom: space(2) }}>
          <Segmented<LangPref> value={i18n.pref} onChange={i18n.setPref} options={[{ value: "system", label: "Ikuti sistem" }, { value: "id", label: "Indonesia" }, { value: "en", label: "English" }]} />
        </View>
        {approvalWatcher.available ? (
          <ListRow icon={<IconTile><BellRing size={18} color={t.fgMuted} /></IconTile>} title="Notifikasi approval" subtitle="Tampilkan approval di notifikasi HP walau app ditutup" trailing={<Switch value={bgApprovals} onValueChange={(v) => void toggleBgApprovals(v)} trackColor={{ true: t.accent }} />} />
        ) : null}
      </Card>
      <Card style={{ paddingVertical: space(2) }}>
        <ListRow first icon={<IconTile><Info size={18} color={t.fgMuted} /></IconTile>} title="Tentang" subtitle={update.info?.available ? `Versi baru tersedia: v${update.info.latest}` : `Toolsmith Mobile v${Constants.expoConfig?.version ?? "?"} · repositori, pembuat, lisensi`} onPress={() => router.push("/about")} trailing={<Row style={{ gap: space(2) }}>{update.info?.available ? <Badge label="Update" tone="success" /> : null}<ChevronRight size={17} color={t.fgFaint} /></Row>} />
      </Card>
    </Screen>
  );
}
