import Constants from "expo-constants";
import { Bug, Coffee, Download, ExternalLink, RefreshCw, FileText, Globe, Monitor, Puzzle, Scale, Server, ShieldCheck, Smartphone, Tag } from "lucide-react-native";
import type { ReactNode } from "react";
import { Linking, Platform, View } from "react-native";
import { useResource } from "../src/hooks/useResource";
import { attempt, timeAgo } from "../src/lib/format";
import { useUpdateCheck } from "../src/lib/updates";
import { useSession } from "../src/session/SessionProvider";
import { dashboardApi } from "../src/shared/api";
import { space, useTheme } from "../src/theme";
import { Badge, Button, Card, IconTile, ListRow, Row, Screen, SectionTitle, Skeleton, Text } from "../src/ui";
import { Logo } from "../src/ui/Logo";

const GITHUB = "https://github.com/arosyihuddin/";
const AUTHOR_URL = "https://www.arosyihuddin.com";
const KOFI_URL = "https://ko-fi.com/arosyihuddin";

const REPOS: { name: string; subtitle: string; repo: string; icon: typeof Server }[] = [
  { name: "Toolsmith MCP", subtitle: "Runtime dan server MCP", repo: "toolsmith-mcp", icon: Server },
  { name: "Toolsmith Console", subtitle: "Console web", repo: "toolsmith-console", icon: Monitor },
  { name: "Toolsmith Extension", subtitle: "Extension browser", repo: "toolsmith-extension", icon: Puzzle },
  { name: "Toolsmith Mobile", subtitle: "App ini (Android dan iOS)", repo: "toolsmith-mobile", icon: Smartphone },
];

const open = (url: string) => void attempt(() => Linking.openURL(url));

export default function AboutScreen() {
  const t = useTheme();
  const { activeInstance, instanceId } = useSession();
  const dash = useResource(() => dashboardApi.snapshot(), [instanceId]);
  const version = Constants.expoConfig?.version ?? "?";
  const build = Platform.OS === "android" ? Constants.expoConfig?.android?.versionCode : Constants.expoConfig?.ios?.buildNumber;
  const mcpVersion = dash.data?.host?.service?.version;
  const update = useUpdateCheck();
  const info = update.info;
  const link = (title: string, subtitle: string, url: string, icon: ReactNode, first = false) => (
    <ListRow key={url} first={first} icon={icon} title={title} subtitle={subtitle} onPress={() => open(url)} trailing={<ExternalLink size={16} color={t.fgFaint} />} />
  );
  const tile = (Icon: typeof Server) => <IconTile><Icon size={18} color={t.fgMuted} /></IconTile>;

  return (
    <Screen>
      <View style={{ alignItems: "center", gap: space(2), paddingVertical: space(4) }}>
        <Logo size={72} />
        <Text size="xl" weight="700">Toolsmith Mobile</Text>
        <Text size="sm" tone="subtle">Versi {version}{build ? ` (build ${build})` : ""}</Text>
        <Text size="sm" tone="muted" style={{ textAlign: "center", paddingHorizontal: space(4) }}>
          Console Toolsmith di HP: pantau runtime, setujui permintaan agent, buka terminal, file, dan proyek langsung dari perangkat Anda.
        </Text>
      </View>

      <SectionTitle title="Pembaruan" />
      {info?.available ? (
        <Card style={{ gap: space(3) }}>
          <Row>
            <Text weight="600" style={{ flex: 1 }}>Versi baru tersedia: v{info.latest}</Text>
            <Badge label="Baru" tone="success" />
          </Row>
          <Text size="xs" tone="subtle">Terpasang v{info.current}{info.publishedAt ? " · dirilis " + timeAgo(info.publishedAt) : ""}</Text>
          {info.notes ? <Text size="sm" tone="muted" numberOfLines={14}>{plainNotes(info.notes)}</Text> : null}
          <Row style={{ flexWrap: "wrap" }}>
            {info.apkUrl ? <Button title="Unduh APK" size="sm" variant="primary" icon={<Download size={15} color={t.accentFg} />} onPress={() => open(info.apkUrl!)} /> : null}
            <Button title="Lihat rilis" size="sm" onPress={() => open(info.pageUrl)} />
          </Row>
          {info.apkUrl ? <Text size="xs" tone="faint">Setelah terunduh, buka file APK lalu pasang di atas versi ini. Data app tetap ada.</Text> : null}
        </Card>
      ) : (
        <Card style={{ paddingVertical: space(2) }}>
          <ListRow first icon={tile(RefreshCw)} title={update.checking ? "Memeriksa…" : "Periksa pembaruan"}
            subtitle={update.error || (info ? `Sudah versi terbaru · diperiksa ${timeAgo(info.checkedAt)}` : "Cek rilis terbaru di GitHub")}
            onPress={update.checking ? undefined : () => void update.check()} />
        </Card>
      )}

      <SectionTitle title="Runtime terhubung" />
      <Card style={{ gap: space(2) }}>
        <Row2 label="Instance" value={activeInstance?.name ?? "—"} />
        <Row2 label="Alamat" value={activeInstance?.baseUrl ?? "—"} mono />
        {dash.loading && !dash.data ? <Skeleton width="45%" height={13} /> : <Row2 label="Toolsmith MCP" value={mcpVersion ? "v" + mcpVersion : "Versi tidak dilaporkan"} />}
      </Card>

      <SectionTitle title="Proyek Toolsmith" />
      <Card style={{ paddingVertical: space(2) }}>
        {REPOS.map((r, i) => link(r.name, r.subtitle, GITHUB + r.repo, tile(r.icon), i === 0))}
      </Card>

      <SectionTitle title="Pembuat" />
      <Card style={{ paddingVertical: space(2) }}>
        {link("Ahmad Rosyihuddin", "arosyihuddin.com", AUTHOR_URL, tile(Globe), true)}
      </Card>

      <SectionTitle title="Dukungan" />
      <Card style={{ paddingVertical: space(2) }}>
        {link("Dukung di Ko-fi", "Traktir kopi untuk pengembangan Toolsmith", KOFI_URL, <IconTile tone="danger"><Coffee size={18} color={t.danger} /></IconTile>, true)}
        {link("Laporkan masalah", "Buka issue di GitHub", GITHUB + "toolsmith-mobile/issues", tile(Bug))}
        {link("Catatan rilis", "Perubahan di setiap versi", GITHUB + "toolsmith-mobile/releases", tile(Tag))}
      </Card>

      <SectionTitle title="Lisensi" />
      <Card style={{ paddingVertical: space(2) }}>
        {link("Apache License 2.0", "© 2026 Ahmad Rosyihuddin", GITHUB + "toolsmith-mobile/blob/main/LICENSE", tile(Scale), true)}
        {link("Lisensi pihak ketiga", "xterm.js, font Meslo dan Inter, dan lainnya", GITHUB + "toolsmith-mobile/blob/main/THIRD_PARTY_LICENSES", tile(FileText))}
      </Card>
      <Text size="xs" tone="faint" style={{ paddingHorizontal: space(2) }}>
        Remote Desktop membuka viewer TailRemote (AGPL-3.0), program terpisah yang terpasang di komputer Anda. TailRemote tidak dibundel di app ini.
      </Text>

      <SectionTitle title="Privasi" />
      <Card>
        <ListRow first icon={tile(ShieldCheck)} title="Data tetap di perangkat dan runtime Anda" subtitle="App terhubung langsung ke runtime Toolsmith Anda. Token API disimpan terenkripsi di perangkat ini." />
      </Card>
      <Text size="xs" tone="faint" style={{ textAlign: "center", marginTop: space(2) }}>Dibuat dengan Expo dan React Native</Text>
    </Screen>
  );
}

/** Release notes as plain text: drop Markdown headings, bold and code marks. */
function plainNotes(md: string): string {
  return md
    .split("\n")
    .filter((l) => !/^SHA-256:/i.test(l.trim()))
    .map((l) => l.replace(/^#+\s*/, "").replace(/\*\*(.+?)\*\*/g, "$1").replace(/`([^`]+)`/g, "$1").replace(/^- /, "• "))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function Row2({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: space(3) }}>
      <Text size="sm" tone="subtle">{label}</Text>
      <Text size="sm" numberOfLines={1} selectable style={{ flexShrink: 1, textAlign: "right", fontFamily: mono ? "monospace" : undefined }}>{value}</Text>
    </View>
  );
}
