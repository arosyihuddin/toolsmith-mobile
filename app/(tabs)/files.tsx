/**
 * Files, styled after the iOS Files app: locations/favourites sidebar on wide
 * screens, back-to-parent link and a large folder title, grid or list view,
 * sort menu, and a long-press action menu per item.
 */
import * as SecureStore from "expo-secure-store";
import { router, useLocalSearchParams } from "expo-router";
import { ArrowDownUp, Check, ChevronLeft, ChevronRight, Ellipsis, Folder, FolderPlus, GitBranch, HardDrive, House, LayoutGrid, List, Pin, Plus, Star } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { ActionSheetIOS, Alert, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { RNText } from "../../src/i18n/text";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useResource } from "../../src/hooks/useResource";
import { fileKind, FOLDER_COLOR } from "../../src/lib/file-icons";
import { attempt, bytes, timeAgo } from "../../src/lib/format";
import { useSession } from "../../src/session/SessionProvider";
import { workspaceApi, workspaceStateApi } from "../../src/shared/api";
import type { WorkspaceItem } from "../../src/shared/types";
import { basename, dirname, displayPath, isHidden, joinPath } from "../../src/shared/workspace-path";
import { elevation, font, radius, space, useTheme } from "../../src/theme";
import { Badge, Button, Card, EmptyState, Field, ListRow, Notice, Row, SearchField, Skeleton, Text } from "../../src/ui";

type Prompt = { kind: "file" | "directory" | "rename" | "move"; item?: WorkspaceItem; value: string } | null;
type SortBy = "name" | "modified" | "size";
type ViewMode = "grid" | "list";
const PREF_KEY = "toolsmith.filesView";

/** Cross-platform action menu built on ActionSheet / Alert. */
function showMenu(title: string, options: { label: string; destructive?: boolean; run: () => void }[]) {
  if (Platform.OS === "ios") {
    ActionSheetIOS.showActionSheetWithOptions(
      { title, options: [...options.map((o) => o.label), "Batal"], cancelButtonIndex: options.length, destructiveButtonIndex: options.findIndex((o) => o.destructive) },
      (i) => options[i]?.run(),
    );
  } else {
    Alert.alert(title, undefined, [...options.map((o) => ({ text: o.label, style: o.destructive ? ("destructive" as const) : ("default" as const), onPress: o.run })), { text: "Batal", style: "cancel" as const }], { cancelable: true });
  }
}

/** Small popover-like menu with checkmarks (sort / view options). */
function OptionsMenu({ visible, onClose, sections }: { visible: boolean; onClose: () => void; sections: { title?: string; items: { label: string; icon?: React.ReactNode; checked?: boolean; run: () => void }[] }[] }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.25)", alignItems: "flex-end" }} onPress={onClose}>
        <Pressable style={{ marginTop: insets.top + 150, marginRight: space(4), width: 250, borderRadius: radius.lg, backgroundColor: t.surfaceRaised, borderWidth: StyleSheet.hairlineWidth, borderColor: t.line, overflow: "hidden", ...elevation(t, 2) }}>
          {sections.map((section, si) => (
            <View key={si} style={{ borderTopWidth: si ? 6 : 0, borderTopColor: t.surfaceHover }}>
              {section.title ? <Text size="xs" tone="faint" style={{ paddingHorizontal: space(4), paddingTop: space(2.5), paddingBottom: space(1) }}>{section.title}</Text> : null}
              {section.items.map((item, i) => (
                <Pressable key={item.label} onPress={() => { item.run(); onClose(); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space(3), paddingHorizontal: space(4), height: 46, backgroundColor: pressed ? t.surfaceHover : "transparent", borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: t.line })}>
                  <View style={{ width: 18 }}>{item.checked ? <Check size={16} color={t.accent} /> : null}</View>
                  <RNText style={{ flex: 1, color: t.fg, fontSize: font.md }}>{item.label}</RNText>
                  {item.icon}
                </Pressable>
              ))}
            </View>
          ))}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** Folder glyph like iOS Files: filled blue folder. */
function FolderGlyph({ size }: { size: number }) {
  return <Folder size={size} color={FOLDER_COLOR} fill={FOLDER_COLOR} strokeWidth={1.2} />;
}

/** Page-shaped file thumbnail with a coloured type glyph. */
function FileGlyph({ name, size }: { name: string; size: number }) {
  const t = useTheme();
  const kind = fileKind(name);
  const ext = name.includes(".") ? name.split(".").pop()!.slice(0, 4).toUpperCase() : "";
  return (
    <View style={{ width: size * 0.78, height: size, borderRadius: size * 0.1, backgroundColor: t.dark ? "#2A2A2C" : "#FFFFFF", borderWidth: StyleSheet.hairlineWidth, borderColor: t.lineStrong, alignItems: "center", justifyContent: "center", gap: 2, ...(t.dark ? null : { shadowColor: "#000", shadowOpacity: 0.06, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 }) }}>
      <kind.Icon size={size * 0.38} color={kind.color} strokeWidth={1.6} />
      {size >= 48 && ext ? <RNText style={{ color: t.fgSubtle, fontSize: 9, fontWeight: "700" }}>{ext}</RNText> : null}
    </View>
  );
}

function Sidebar({ path, onOpen }: { path: string; onOpen: (p: string) => void }) {
  const t = useTheme();
  const { instanceId } = useSession();
  const state = useResource(() => workspaceStateApi.state(), [instanceId]);
  const folders = (state.data?.favorites ?? []).filter((f) => f.type === "directory");
  const pins = [...(state.data?.pins ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
  const Item = ({ icon, label, target }: { icon: React.ReactNode; label: string; target: string }) => {
    const on = path === target;
    return (
      <Pressable onPress={() => onOpen(target)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space(2.5), height: 36, paddingHorizontal: space(2.5), borderRadius: radius.md, backgroundColor: on ? t.accentTint : pressed ? t.surfaceHover : "transparent" })}>
        {icon}
        <RNText numberOfLines={1} style={{ flex: 1, color: on ? t.accent : t.fg, fontSize: font.md, fontWeight: on ? "600" : "400" }}>{label}</RNText>
      </Pressable>
    );
  };
  const Title = ({ text }: { text: string }) => <Text size="sm" weight="700" style={{ paddingHorizontal: space(3), marginTop: space(5), marginBottom: space(1.5) }}>{text}</Text>;
  return (
    <ScrollView style={{ width: 220, flexGrow: 0, flexShrink: 0, borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: t.line, backgroundColor: t.canvas }} contentContainerStyle={{ padding: space(3), paddingBottom: space(10) }}>
      <Title text="Lokasi" />
      <Item icon={<House size={18} color={t.accent} />} label="Home" target="." />
      <Item icon={<HardDrive size={18} color={t.fgMuted} />} label="Root" target="/" />
      {folders.length ? <Title text="Favorit" /> : null}
      {folders.map((f) => <Item key={f.path} icon={<Star size={17} color={t.warning} />} label={f.name} target={f.path} />)}
      {pins.length ? <Title text="Tersemat" /> : null}
      {pins.map((p) => <Item key={p.path} icon={<Pin size={17} color={t.fgMuted} />} label={p.name} target={p.path} />)}
    </ScrollView>
  );
}

export default function FilesScreen() {
  const t = useTheme();
  const params = useLocalSearchParams<{ path?: string }>();
  const { instanceId } = useSession();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const [path, setPath] = useState(params.path || ".");
  useEffect(() => { if (params.path) setPath(params.path); }, [params.path]);
  const [showHidden, setShowHidden] = useState(false);
  const [query, setQuery] = useState("");
  const [prompt, setPrompt] = useState<Prompt>(null);
  const [showGit, setShowGit] = useState(false);
  const [mode, setMode] = useState<ViewMode>("grid");
  const [sortBy, setSortBy] = useState<SortBy>("name");
  const [menu, setMenu] = useState<"sort" | "more" | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const listing = useResource(() => workspaceApi.list(path), [instanceId, path]);
  const state = useResource(() => workspaceStateApi.state(), [instanceId]);
  const git = useResource(() => (showGit ? workspaceApi.gitStatus(path) : Promise.resolve(null)), [instanceId, path, showGit]);

  useEffect(() => {
    SecureStore.getItemAsync(PREF_KEY).then((v) => {
      if (!v) return;
      const [m, s] = v.split(":");
      if (m === "grid" || m === "list") setMode(m);
      if (s === "name" || s === "modified" || s === "size") setSortBy(s);
    }).catch(() => undefined);
  }, []);
  const savePref = (m: ViewMode, s: SortBy) => void SecureStore.setItemAsync(PREF_KEY, `${m}:${s}`).catch(() => undefined);
  const changeMode = (m: ViewMode) => { setMode(m); savePref(m, sortBy); };
  const changeSort = (s: SortBy) => { setSortBy(s); savePref(mode, s); };

  const favorites = new Set((state.data?.favorites ?? []).map((f) => f.path));
  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const cmp = (a: WorkspaceItem, b: WorkspaceItem) =>
      sortBy === "modified" ? b.modified.localeCompare(a.modified) : sortBy === "size" ? (b.size ?? 0) - (a.size ?? 0) : a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
    return (listing.data?.items ?? [])
      .filter((i) => (showHidden || !isHidden(i.name)) && (!q || i.name.toLowerCase().includes(q)))
      .sort((a, b) => (a.type === b.type ? cmp(a, b) : a.type === "directory" ? -1 : 1));
  }, [listing.data, showHidden, query, sortBy]);

  const go = (p: string) => { setPath(p); setQuery(""); };
  const open = (item: WorkspaceItem) => {
    const full = joinPath(path, item.name);
    if (item.type === "directory") { go(full); return; }
    router.push({ pathname: "/editor", params: { path: full } });
  };
  const mutate = (action: () => Promise<unknown>) => void attempt(async () => { await action(); await listing.reload(); await state.reload(); });

  const itemMenu = (item: WorkspaceItem) => {
    const full = joinPath(path, item.name);
    showMenu(item.name, [
      ...(item.type === "directory"
        ? [{ label: "Buka sebagai proyek di Editor", run: () => router.navigate({ pathname: "/code", params: { root: full } }) }]
        : [{ label: "Buka di Editor", run: () => router.navigate({ pathname: "/code", params: { file: full } }) }]),
      { label: "Info", run: () => void attempt(async () => { const s = await workspaceApi.stat(full); Alert.alert(s.name, `${displayPath(s.path)}\n${s.type} · ${bytes(s.size)}\nmode ${s.mode}\ndiubah ${new Date(s.modified).toLocaleString()}\ndibuat ${new Date(s.created).toLocaleString()}${s.children !== undefined ? `\n${s.children} item` : ""}`); }) },
      { label: favorites.has(full) ? "Hapus dari favorit" : "Tambah ke favorit", run: () => mutate(() => (favorites.has(full) ? workspaceStateApi.removeFavorite(full) : workspaceStateApi.addFavorite(full, item.name, item.type))) },
      ...(item.type === "directory" ? [{ label: "Sematkan", run: () => mutate(() => workspaceStateApi.addPin(full, item.name)) }] : []),
      { label: "Ganti nama", run: () => setPrompt({ kind: "rename", item, value: item.name }) },
      { label: "Duplikat", run: () => mutate(() => workspaceApi.duplicate(full)) },
      { label: "Pindahkan", run: () => setPrompt({ kind: "move", item, value: path }) },
      { label: "Hapus", destructive: true, run: () => Alert.alert("Hapus?", `${item.name} akan dihapus.`, [{ text: "Batal", style: "cancel" }, { text: "Hapus", style: "destructive", onPress: () => mutate(() => workspaceApi.remove(full)) }]) },
    ]);
  };

  const submitPrompt = () => {
    if (!prompt) return;
    const value = prompt.value.trim();
    if (!value) return;
    const p = prompt;
    setPrompt(null);
    if (p.kind === "file" || p.kind === "directory") mutate(() => workspaceApi.create(joinPath(path, value), p.kind as "file" | "directory"));
    else if (p.kind === "rename" && p.item) mutate(() => workspaceApi.rename(joinPath(path, p.item!.name), value));
    else if (p.kind === "move" && p.item) mutate(() => workspaceApi.move(joinPath(path, p.item!.name), value));
  };

  const atTop = path === "." || path === "/";
  const title = path === "." ? "Home" : path === "/" ? "Root" : basename(path);
  const parentLabel = atTop ? null : dirname(path) === "." ? "Home" : dirname(path) === "/" ? "Root" : basename(dirname(path));
  const contentWidth = (wide ? width - 220 : width) - space(8);
  const columns = Math.max(3, Math.floor(contentWidth / 132));
  const tile = contentWidth / columns;
  const subtitle = (item: WorkspaceItem) => (item.type === "file" ? `${bytes(item.size)} · ${timeAgo(item.modified)}` : timeAgo(item.modified));

  const toolbarBtn = (icon: React.ReactNode, onPress: () => void, label: string, on?: boolean) => (
    <Pressable accessibilityLabel={label} onPress={onPress} hitSlop={6} style={({ pressed }) => ({ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: on ? t.accentTint : pressed ? t.surfaceActive : t.surfaceHover })}>
      {icon}
    </Pressable>
  );

  const body = (
    <ScrollView
      style={{ flex: 1, backgroundColor: t.surface }}
      contentContainerStyle={{ paddingHorizontal: space(4), paddingBottom: space(10), gap: space(3) }}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void Promise.all([listing.refresh(), state.refresh()]).finally(() => setRefreshing(false)); }} tintColor={t.fgSubtle} />}
    >
      {/* back link + title + toolbar */}
      <View style={{ gap: space(1) }}>
        {parentLabel ? (
          <Pressable onPress={() => go(dirname(path))} hitSlop={8} style={{ alignSelf: "flex-start" }}>
            <Row style={{ gap: 0 }}><ChevronLeft size={20} color={t.accent} /><Text tone="accent">{parentLabel}</Text></Row>
          </Pressable>
        ) : <View style={{ height: 22 }} />}
        <Row style={{ justifyContent: "space-between", gap: space(3) }}>
          <Text size="xl" weight="700" numberOfLines={1} style={{ flex: 1 }}>{title}</Text>
          <Row style={{ gap: space(2) }}>
            {toolbarBtn(mode === "grid" ? <List size={18} color={t.fgMuted} /> : <LayoutGrid size={17} color={t.fgMuted} />, () => changeMode(mode === "grid" ? "list" : "grid"), mode === "grid" ? "Tampilan list" : "Tampilan grid")}
            {toolbarBtn(<ArrowDownUp size={17} color={t.fgMuted} />, () => setMenu("sort"), "Urutkan")}
            {toolbarBtn(<Plus size={19} color={t.fgMuted} />, () => showMenu("Baru", [
              { label: "Folder baru", run: () => setPrompt({ kind: "directory", value: "" }) },
              { label: "File baru", run: () => setPrompt({ kind: "file", value: "" }) },
            ]), "Baru")}
            {toolbarBtn(<Ellipsis size={18} color={t.fgMuted} />, () => setMenu("more"), "Lainnya", showGit)}
          </Row>
        </Row>
        <Text size="xs" tone="faint" numberOfLines={1} selectable>{displayPath(path)}</Text>
      </View>
      <SearchField value={query} onChangeText={setQuery} placeholder={`Cari di ${title}`} />

      {prompt ? (
        <Card>
          <Field
            label={prompt.kind === "file" ? "Nama file baru" : prompt.kind === "directory" ? "Nama folder baru" : prompt.kind === "rename" ? "Nama baru" : "Pindahkan ke folder"}
            value={prompt.value}
            onChangeText={(v) => setPrompt((p) => (p ? { ...p, value: v } : p))}
            autoFocus
            onSubmitEditing={submitPrompt}
          />
          <Row style={{ justifyContent: "flex-end" }}><Button size="sm" title="Batal" variant="ghost" onPress={() => setPrompt(null)} /><Button size="sm" title="OK" variant="primary" onPress={submitPrompt} disabled={!prompt.value.trim()} /></Row>
        </Card>
      ) : null}

      {listing.error ? <Notice text={listing.error} /> : null}

      {showGit && git.data ? (
        <Card style={{ paddingVertical: space(2) }}>
          <Row style={{ gap: space(2), paddingTop: space(1.5) }}><GitBranch size={16} color={t.fgMuted} /><Text weight="600">Perubahan git · {git.data.repo}</Text></Row>
          {git.data.files.length === 0 ? <Text size="sm" tone="subtle" style={{ paddingBottom: space(2) }}>Tidak ada perubahan.</Text> : null}
          {git.data.files.map((f, i) => (
            <ListRow key={f.path} first={i === 0} title={f.name} subtitle={f.path}
              trailing={<Badge label={f.status} tone={f.kind === "added" || f.kind === "untracked" ? "success" : f.kind === "deleted" ? "danger" : "warning"} />}
              onPress={() => router.push({ pathname: "/editor", params: { path: f.path, diff: "1" } })} />
          ))}
        </Card>
      ) : null}
      {showGit && git.error ? <Notice tone="warning" text={git.error} /> : null}

      {listing.loading && !listing.data ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
          {Array.from({ length: columns * 2 }, (_, i) => (
            <View key={i} style={{ width: tile, alignItems: "center", paddingVertical: space(3), gap: space(2) }}>
              <Skeleton width={64} height={54} radius={12} /><Skeleton width={70} height={11} />
            </View>
          ))}
        </View>
      ) : null}
      {listing.data && items.length === 0 ? <EmptyState icon={<FolderPlus size={26} color={t.fgSubtle} strokeWidth={1.6} />} title={query ? "Tidak ada yang cocok" : "Folder kosong"} body={query ? undefined : "Ketuk + untuk membuat file atau folder."} /> : null}

      {items.length && mode === "grid" ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -space(1) }}>
          {items.map((item) => {
            const full = joinPath(path, item.name);
            return (
              <Pressable key={item.name} onPress={() => open(item)} onLongPress={() => itemMenu(item)} delayLongPress={350}
                style={({ pressed }) => ({ width: tile, alignItems: "center", paddingVertical: space(3), paddingHorizontal: space(1.5), borderRadius: radius.md, backgroundColor: pressed ? t.surfaceHover : "transparent", opacity: item.ignored ? 0.55 : 1 })}>
                <View style={{ height: 70, justifyContent: "flex-end", alignItems: "center" }}>
                  {item.type === "directory" ? <FolderGlyph size={66} /> : <FileGlyph name={item.name} size={60} />}
                  {favorites.has(full) ? <View style={{ position: "absolute", right: -4, bottom: 2 }}><Star size={14} color={t.warning} fill={t.warning} /></View> : null}
                </View>
                <RNText numberOfLines={2} style={{ marginTop: space(2), color: t.fg, fontSize: font.sm, fontWeight: "500", textAlign: "center" }}>{item.name}</RNText>
                <RNText numberOfLines={1} style={{ marginTop: 2, color: t.fgSubtle, fontSize: 11, textAlign: "center" }}>{subtitle(item)}</RNText>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {items.length && mode === "list" ? (
        <Card style={{ paddingVertical: space(1), gap: 0 }}>
          {items.map((item, i) => {
            const full = joinPath(path, item.name);
            return (
              <ListRow key={item.name} first={i === 0}
                icon={<View style={{ width: 40, alignItems: "center" }}>{item.type === "directory" ? <FolderGlyph size={34} /> : <FileGlyph name={item.name} size={32} />}</View>}
                title={item.name}
                subtitle={subtitle(item) + (item.ignored ? " · diabaikan git" : "")}
                onPress={() => open(item)}
                onLongPress={() => itemMenu(item)}
                trailing={<Row style={{ gap: space(2) }}>{favorites.has(full) ? <Star size={14} color={t.warning} fill={t.warning} /> : null}{item.type === "directory" ? <ChevronRight size={16} color={t.fgFaint} /> : null}</Row>}
              />
            );
          })}
        </Card>
      ) : null}
      {items.length ? <Text size="xs" tone="faint" style={{ textAlign: "center" }}>{items.length} item · tekan lama untuk menu</Text> : null}
    </ScrollView>
  );

  return (
    <View style={{ flex: 1, flexDirection: "row", backgroundColor: t.surface }}>
      {wide ? <Sidebar path={path} onOpen={go} /> : null}
      {body}
      <OptionsMenu
        visible={menu === "sort"}
        onClose={() => setMenu(null)}
        sections={[
          { title: "Urutkan berdasarkan", items: [
            { label: "Nama", checked: sortBy === "name", run: () => changeSort("name") },
            { label: "Tanggal diubah", checked: sortBy === "modified", run: () => changeSort("modified") },
            { label: "Ukuran", checked: sortBy === "size", run: () => changeSort("size") },
          ] },
          { title: "Tampilan", items: [
            { label: "Ikon", checked: mode === "grid", icon: <LayoutGrid size={16} color={t.fgSubtle} />, run: () => changeMode("grid") },
            { label: "Daftar", checked: mode === "list", icon: <List size={16} color={t.fgSubtle} />, run: () => changeMode("list") },
          ] },
        ]}
      />
      <OptionsMenu
        visible={menu === "more"}
        onClose={() => setMenu(null)}
        sections={[{ items: [
          { label: "Tampilkan tersembunyi", checked: showHidden, run: () => setShowHidden((v) => !v) },
          { label: "Perubahan git", checked: showGit, icon: <GitBranch size={16} color={t.fgSubtle} />, run: () => setShowGit((v) => !v) },
          { label: "Favorites", icon: <Star size={16} color={t.fgSubtle} />, run: () => router.push("/favorites") },
        ] }]}
      />
    </View>
  );
}
