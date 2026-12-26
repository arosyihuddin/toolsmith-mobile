/**
 * Code editor, ported from toolsmith-console's workspace editor: open a folder
 * as the project, browse its tree, keep several files open as tabs, edit with
 * CodeMirror, save, quick open / search, git changes and a project terminal.
 * Open tabs are stored with the runtime's editor-session API, so they match the
 * web console for the same project.
 */
import * as SecureStore from "expo-secure-store";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { ArrowUp, ChevronLeft, File as FileIcon, Folder, FolderOpen, FolderTree, GitBranch, Minus, Plus, Redo2, Save, Search, SquareTerminal, Undo2, X } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text as RNText, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CodeEditorView, type CodeEditorHandle } from "../src/editor/CodeEditorView";
import { useResource } from "../src/hooks/useResource";
import { attempt, timeAgo } from "../src/lib/format";
import { useSession } from "../src/session/SessionProvider";
import { projectsApi, workspaceApi, workspaceStateApi, type GitChangeFile } from "../src/shared/api";
import { errorMessage } from "../src/shared/http";
import type { WorkspaceItem } from "../src/shared/types";
import { basename, dirname, displayPath, isHidden, joinPath, previewKindFor } from "../src/shared/workspace-path";
import { TerminalPanel } from "../src/terminal/TerminalPanel";
import { font, radius, space, useTheme } from "../src/theme";
import { Badge, Button, Card, EmptyState, ListRow, Notice, Row, Screen, SearchField, SectionTitle, Segmented, Text } from "../src/ui";

interface Tab { path: string; name: string; dirty: boolean }

const rootKey = (instanceId: string | null) => "toolsmith.editorRoot." + (instanceId ?? "none").replace(/[^A-Za-z0-9._-]/g, "_");
const MAX_INDEX_FILES = 2500;
const MAX_INDEX_DIRS = 800;
const MAX_CONTENT_FILES = 400;

function IconButton({ icon, onPress, active, disabled, label }: { icon: React.ReactNode; onPress: () => void; active?: boolean; disabled?: boolean; label: string }) {
  const t = useTheme();
  return (
    <Pressable accessibilityLabel={label} onPress={onPress} disabled={disabled} hitSlop={6} style={({ pressed }) => ({ width: 36, height: 36, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: active ? t.surfaceActive : pressed ? t.surfaceHover : "transparent", opacity: disabled ? 0.4 : 1 })}>
      {icon}
    </Pressable>
  );
}

/** Lazy folder tree for the project (one level at a time, like a file browser). */
function TreePanel({ root, onOpenFile, onClose }: { root: string; onOpenFile: (path: string, name: string) => void; onClose?: () => void }) {
  const t = useTheme();
  const [dir, setDir] = useState(root);
  const [showHidden, setShowHidden] = useState(false);
  useEffect(() => setDir(root), [root]);
  const { data, error, loading } = useResource(() => workspaceApi.list(dir), [dir]);
  const items = (data?.items ?? []).filter((i) => showHidden || !isHidden(i.name)).sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === "directory" ? -1 : 1));
  const atRoot = dir === root;
  return (
    <View style={{ flex: 1, backgroundColor: t.surface }}>
      <Row style={{ padding: space(2), gap: space(1), borderBottomColor: t.line, borderBottomWidth: StyleSheet.hairlineWidth }}>
        <IconButton label="Folder induk" icon={<ArrowUp size={18} color={t.fg} />} disabled={atRoot} onPress={() => setDir(dirname(dir))} />
        <Text size="sm" tone="muted" numberOfLines={1} style={{ flex: 1 }}>{atRoot ? basename(root) || "Home" : dir.slice(root === "." ? 0 : root.length + 1)}</Text>
        <Pressable onPress={() => setShowHidden((v) => !v)}><Text size="xs" tone={showHidden ? "accent" : "faint"}>.tersembunyi</Text></Pressable>
        {onClose ? <IconButton label="Tutup" icon={<X size={18} color={t.fgSubtle} />} onPress={onClose} /> : null}
      </Row>
      {error ? <View style={{ padding: space(2) }}><Notice text={error} /></View> : null}
      {loading ? <ActivityIndicator style={{ marginTop: space(4) }} color={t.fgSubtle} /> : null}
      <ScrollView keyboardShouldPersistTaps="handled">
        {items.map((item: WorkspaceItem) => {
          const path = joinPath(dir, item.name);
          return (
            <Pressable key={item.name} onPress={() => (item.type === "directory" ? setDir(path) : onOpenFile(path, item.name))} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space(2), paddingHorizontal: space(3), paddingVertical: space(2), backgroundColor: pressed ? t.surfaceHover : "transparent", opacity: item.ignored ? 0.55 : 1 })}>
              {item.type === "directory" ? <Folder size={16} color={t.accent} /> : <FileIcon size={16} color={t.fgSubtle} />}
              <RNText numberOfLines={1} style={{ color: t.fg, fontSize: font.sm, flex: 1 }}>{item.name}</RNText>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** Quick open (file name) and content search across the project, like the console's palette and global search. */
function SearchSheet({ root, visible, onClose, onOpenFile }: { root: string; visible: boolean; onClose: () => void; onOpenFile: (path: string, name: string) => void }) {
  const t = useTheme();
  const [mode, setMode] = useState<"files" | "content">("files");
  const [query, setQuery] = useState("");
  const [files, setFiles] = useState<{ path: string; name: string }[] | null>(null);
  const [indexing, setIndexing] = useState(false);
  const [hits, setHits] = useState<{ path: string; line: number; text: string }[]>([]);
  const [searching, setSearching] = useState(false);
  const run = useRef(0);

  useEffect(() => { setFiles(null); setHits([]); }, [root]);
  useEffect(() => {
    if (!visible || files || indexing) return;
    setIndexing(true);
    (async () => {
      const found: { path: string; name: string }[] = [];
      const queue = [root];
      const visited = new Set<string>();
      while (queue.length && found.length < MAX_INDEX_FILES && visited.size < MAX_INDEX_DIRS) {
        const dir = queue.shift()!;
        if (visited.has(dir)) continue;
        visited.add(dir);
        const data = await workspaceApi.list(dir).catch(() => null);
        for (const item of data?.items ?? []) {
          if (item.name.startsWith(".") || item.ignored) continue;
          const path = joinPath(data!.path, item.name);
          if (item.type === "directory") queue.push(path);
          else found.push({ path, name: item.name });
        }
      }
      setFiles(found);
    })().finally(() => setIndexing(false));
  }, [visible, files, root]);

  const q = query.trim().toLowerCase();
  const nameResults = (files ?? []).filter((f) => !q || f.path.toLowerCase().includes(q)).sort((a, b) => Number(!a.name.toLowerCase().startsWith(q)) - Number(!b.name.toLowerCase().startsWith(q))).slice(0, 80);

  const searchContent = async () => {
    if (!q || !files) return;
    const id = ++run.current;
    setSearching(true);
    setHits([]);
    const out: { path: string; line: number; text: string }[] = [];
    try {
      for (const f of files.filter((x) => !previewKindFor(x.name)).slice(0, MAX_CONTENT_FILES)) {
        if (id !== run.current || out.length >= 200) break;
        const content = await workspaceApi.readFile(f.path).catch(() => "");
        content.split("\n").forEach((text, i) => { if (out.length < 200 && text.toLowerCase().includes(q)) out.push({ path: f.path, line: i + 1, text: text.trim().slice(0, 160) }); });
        if (id === run.current) setHits([...out]);
      }
    } finally { if (id === run.current) setSearching(false); }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: t.surface }}>
        <Row style={{ padding: space(3), gap: space(2) }}>
          <View style={{ flex: 1 }}>
            <SearchField autoFocus value={query} onChangeText={setQuery} placeholder={mode === "files" ? "Nama file…" : "Teks di dalam file…"} onSubmitEditing={() => { if (mode === "content") void searchContent(); }} returnKeyType="search" />
          </View>
          <Button title="Tutup" variant="ghost" onPress={onClose} />
        </Row>
        <View style={{ paddingHorizontal: space(3) }}>
          <Segmented value={mode} onChange={setMode} options={[{ value: "files", label: "Buka file" }, { value: "content", label: "Cari isi" }]} />
        </View>
        {indexing ? <Text size="xs" tone="faint" style={{ padding: space(3) }}>Mengindeks file proyek…</Text> : null}
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space(3), gap: space(1) }}>
          {mode === "files" ? nameResults.map((f) => (
            <ListRow key={f.path} title={f.name} subtitle={f.path} onPress={() => { onClose(); onOpenFile(f.path, f.name); }} />
          )) : (
            <>
              <Button title={searching ? "Mencari…" : "Cari"} variant="primary" loading={searching} disabled={!q || !files} onPress={() => void searchContent()} />
              {hits.map((h, i) => (
                <ListRow key={h.path + h.line + ":" + i} title={`${basename(h.path)}:${h.line}`} subtitle={h.text} onPress={() => { onClose(); onOpenFile(h.path, basename(h.path)); }} />
              ))}
              {!searching && q && hits.length === 0 ? <Text size="sm" tone="subtle">Tekan Cari untuk mencari di {Math.min(files?.length ?? 0, MAX_CONTENT_FILES)} file.</Text> : null}
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

/** Chooser shown when no project is open (or when switching). */
function ProjectChooser({ onOpen, onCancel }: { onOpen: (path: string, name?: string) => void; onCancel?: () => void }) {
  const t = useTheme();
  const { instanceId } = useSession();
  const state = useResource(() => workspaceStateApi.state(), [instanceId]);
  const projects = useResource(() => projectsApi.list(), [instanceId]);
  const [dir, setDir] = useState(".");
  const listing = useResource(() => workspaceApi.list(dir), [instanceId, dir]);
  const folders = (listing.data?.items ?? []).filter((i) => i.type === "directory" && !isHidden(i.name)).sort((a, b) => a.name.localeCompare(b.name));

  return (
    <Screen>
      {onCancel ? <Button title="Kembali ke editor" variant="ghost" icon={<ChevronLeft size={16} color={t.fgMuted} />} onPress={onCancel} /> : null}
      <Text size="lg" weight="600">Buka folder sebagai proyek</Text>
      {state.data?.recents.length ? (
        <>
          <SectionTitle title="Terakhir dibuka" />
          <Card>
            {state.data.recents.slice(0, 8).map((r, i) => (
              <ListRow key={r.path} first={i === 0} icon={<FolderOpen size={18} color={t.accent} />} title={r.name} subtitle={`${displayPath(r.path)} · ${timeAgo(r.openedAt)}`} onPress={() => onOpen(r.path, r.name)} />
            ))}
          </Card>
        </>
      ) : null}
      {projects.data?.length ? (
        <>
          <SectionTitle title="Proyek" />
          <Card>
            {projects.data.map((p, i) => (
              <ListRow key={p.id} first={i === 0} icon={<FolderOpen size={18} color={t.fgMuted} />} title={p.name} subtitle={p.root} onPress={() => onOpen(p.root, p.name)} />
            ))}
          </Card>
        </>
      ) : null}
      <SectionTitle title="Telusuri" />
      <Card>
        <Row>
          <IconButton label="Folder induk" icon={<ArrowUp size={18} color={t.fg} />} disabled={dir === "." || dir === "/"} onPress={() => setDir(dirname(dir))} />
          <Text size="sm" tone="muted" style={{ flex: 1 }} numberOfLines={1}>{displayPath(dir)}</Text>
          <Button title="Buka folder ini" variant="primary" onPress={() => onOpen(dir)} />
        </Row>
        {listing.error ? <Notice text={listing.error} /> : null}
        {folders.map((f, i) => (
          <ListRow key={f.name} first={i === 0} icon={<Folder size={18} color={t.accent} />} title={f.name} onPress={() => setDir(joinPath(dir, f.name))} />
        ))}
        {listing.data && folders.length === 0 ? <Text size="sm" tone="subtle">Tidak ada subfolder.</Text> : null}
      </Card>
    </Screen>
  );
}

function GitSheet({ root, visible, onClose }: { root: string; visible: boolean; onClose: () => void }) {
  const t = useTheme();
  const { data, error, loading, reload } = useResource(() => (visible ? workspaceApi.gitStatus(root) : Promise.resolve(null)), [root, visible]);
  const tone = (f: GitChangeFile) => (f.kind === "added" || f.kind === "untracked" ? "success" : f.kind === "deleted" ? "danger" : "warning");
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: t.surface }}>
        <Row style={{ padding: space(3), justifyContent: "space-between" }}>
          <Text weight="600">Perubahan git{data?.repo ? " · " + data.repo : ""}</Text>
          <Row><Button title="Muat ulang" variant="ghost" onPress={() => void reload()} /><Button title="Tutup" variant="ghost" onPress={onClose} /></Row>
        </Row>
        <ScrollView contentContainerStyle={{ padding: space(3), gap: space(1) }}>
          {loading ? <ActivityIndicator color={t.fgSubtle} /> : null}
          {error ? <Notice tone="warning" text={error} /> : null}
          {data && data.files.length === 0 ? <EmptyState title="Tidak ada perubahan" /> : null}
          {data?.files.map((f) => (
            <ListRow key={f.path} title={f.name} subtitle={f.path} trailing={<Badge label={f.status} tone={tone(f)} />} onPress={() => { onClose(); router.push({ pathname: "/editor", params: { path: f.path, diff: "1" } }); }} />
          ))}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

export default function CodeScreen() {
  const t = useTheme();
  const params = useLocalSearchParams<{ root?: string; file?: string }>();
  const { instanceId } = useSession();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const editor = useRef<CodeEditorHandle>(null);
  const [ready, setReady] = useState(false);
  const [root, setRoot] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [active, setActive] = useState("");
  const [loadingFile, setLoadingFile] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [treeOpen, setTreeOpen] = useState(wide);
  const [searchOpen, setSearchOpen] = useState(false);
  const [gitOpen, setGitOpen] = useState(false);
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [fontSize, setFontSize] = useState(13);
  const tabsRef = useRef<Tab[]>([]);
  tabsRef.current = tabs;
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const scheduleSessionSave = useCallback((forRoot: string, nextTabs: Tab[], nextActive: string) => {
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      void workspaceStateApi.saveEditorSession(forRoot, nextTabs.map((x) => x.path), nextActive || null).catch(() => undefined);
    }, 800);
  }, []);

  const openFile = useCallback(async (path: string, name?: string, opts: { focus?: boolean; forRoot?: string } = {}) => {
    const focus = opts.focus ?? true;
    if (previewKindFor(path)) { router.push({ pathname: "/editor", params: { path } }); return; }
    const existing = tabsRef.current.find((x) => x.path === path);
    if (existing) {
      if (focus) { setActive(path); editor.current?.open(path); }
      return;
    }
    setLoadingFile(true);
    setError(null);
    try {
      const content = await workspaceApi.readFile(path);
      const tab: Tab = { path, name: name ?? basename(path), dirty: false };
      const next = [...tabsRef.current, tab];
      tabsRef.current = next;
      setTabs(next);
      editor.current?.open(path, content, content);
      if (focus) setActive(path);
    } catch (e) {
      setError(errorMessage(e, "Gagal membuka file"));
    } finally {
      setLoadingFile(false);
    }
  }, []);

  /** Opens a folder as the project and restores its tabs from the runtime. */
  const openFolder = useCallback(async (path: string, name?: string) => {
    for (const tab of tabsRef.current) editor.current?.close(tab.path);
    tabsRef.current = [];
    setTabs([]);
    setActive("");
    setRoot(path);
    setChoosing(false);
    setTerminalOpen(false);
    void SecureStore.setItemAsync(rootKey(instanceId), path).catch(() => undefined);
    if (path !== ".") void workspaceStateApi.touchRecent(path, name ?? basename(path)).catch(() => undefined);
    const session = await workspaceStateApi.getEditorSession(path).catch(() => null);
    for (const tabPath of session?.tabs ?? []) await openFile(tabPath, undefined, { focus: false });
    const restored = tabsRef.current;
    const first = session?.activePath && restored.some((x) => x.path === session.activePath) ? session.activePath : restored[0]?.path ?? "";
    if (first) { setActive(first); editor.current?.open(first); }
  }, [instanceId, openFile]);

  // Start: route params, else the last project for this instance.
  useEffect(() => {
    if (!ready) return;
    (async () => {
      if (params.root) await openFolder(params.root);
      else {
        const last = await SecureStore.getItemAsync(rootKey(instanceId)).catch(() => null);
        if (last) await openFolder(last); else setChoosing(true);
      }
      if (params.file) await openFile(params.file);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, instanceId, params.root, params.file]);

  useEffect(() => { if (root !== null) scheduleSessionSave(root, tabs, active); }, [root, tabs.map((x) => x.path).join("\n"), active]);

  const select = (path: string) => { setActive(path); editor.current?.open(path); };

  const save = async (path = active) => {
    if (!path) return;
    setSaving(true);
    try {
      const content = (await editor.current?.getContent(path)) ?? "";
      await workspaceApi.writeFile(path, content);
      editor.current?.markSaved(path, content);
    } catch (e) {
      Alert.alert("Gagal menyimpan", errorMessage(e, "Gagal menyimpan file"));
    } finally { setSaving(false); }
  };
  const saveAll = async () => { for (const tab of tabsRef.current.filter((x) => x.dirty)) await save(tab.path); };

  const closeTab = (path: string) => {
    const doClose = () => {
      editor.current?.close(path);
      const index = tabsRef.current.findIndex((x) => x.path === path);
      const next = tabsRef.current.filter((x) => x.path !== path);
      tabsRef.current = next;
      setTabs(next);
      if (active === path) {
        const fallback = next[Math.max(0, index - 1)]?.path ?? "";
        setActive(fallback);
        if (fallback) editor.current?.open(fallback);
      }
    };
    const tab = tabsRef.current.find((x) => x.path === path);
    if (tab?.dirty) Alert.alert("Perubahan belum disimpan", `${tab.name} punya perubahan yang belum disimpan.`, [
      { text: "Batal", style: "cancel" },
      { text: "Buang", style: "destructive", onPress: doClose },
      { text: "Simpan", onPress: () => void save(path).then(doClose) },
    ]);
    else doClose();
  };

  const onDirty = useCallback((path: string, dirty: boolean) => {
    setTabs((list) => list.map((x) => (x.path === path ? { ...x, dirty } : x)));
  }, []);

  const switchProject = () => {
    if (tabsRef.current.some((x) => x.dirty)) {
      Alert.alert("Perubahan belum disimpan", "Simpan semua file sebelum ganti proyek?", [
        { text: "Batal", style: "cancel" },
        { text: "Buang", style: "destructive", onPress: () => setChoosing(true) },
        { text: "Simpan semua", onPress: () => void saveAll().then(() => setChoosing(true)) },
      ]);
    } else setChoosing(true);
  };

  const activeTab = tabs.find((x) => x.path === active);
  const dirtyCount = tabs.filter((x) => x.dirty).length;
  const showChooser = choosing || (ready && root === null);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.surface }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}>
      <Stack.Screen options={{
        title: root ? (root === "." ? "Home" : basename(root)) : "Editor",
        headerRight: () => (root !== null && !showChooser ? <Button title="Ganti proyek" variant="ghost" onPress={switchProject} /> : null),
      }} />

      {showChooser ? (
        <View style={StyleSheet.absoluteFill}>
          <ProjectChooser onOpen={(p, n) => void openFolder(p, n)} onCancel={root !== null ? () => setChoosing(false) : undefined} />
        </View>
      ) : null}

      <View style={{ flex: 1, display: showChooser ? "none" : "flex" }}>
        {/* toolbar */}
        <Row style={{ paddingHorizontal: space(1.5), paddingVertical: space(1), gap: space(0.5), backgroundColor: t.canvas, borderBottomColor: t.line, borderBottomWidth: StyleSheet.hairlineWidth }}>
          <IconButton label="File tree" active={treeOpen} icon={<FolderTree size={18} color={t.fg} />} onPress={() => setTreeOpen((v) => !v)} />
          <IconButton label="Cari" icon={<Search size={18} color={t.fg} />} onPress={() => setSearchOpen(true)} />
          <IconButton label="Perubahan git" icon={<GitBranch size={18} color={t.fg} />} onPress={() => setGitOpen(true)} />
          <IconButton label="Terminal proyek" active={terminalOpen} icon={<SquareTerminal size={18} color={t.fg} />} onPress={() => setTerminalOpen((v) => !v)} />
          <View style={{ flex: 1 }} />
          <IconButton label="Undo" icon={<Undo2 size={18} color={t.fg} />} disabled={!activeTab} onPress={() => editor.current?.undo()} />
          <IconButton label="Redo" icon={<Redo2 size={18} color={t.fg} />} disabled={!activeTab} onPress={() => editor.current?.redo()} />
          <IconButton label="Perkecil" icon={<Minus size={16} color={t.fg} />} onPress={() => { const n = Math.max(9, fontSize - 1); setFontSize(n); editor.current?.setFontSize(n); }} />
          <IconButton label="Perbesar" icon={<Plus size={16} color={t.fg} />} onPress={() => { const n = Math.min(24, fontSize + 1); setFontSize(n); editor.current?.setFontSize(n); }} />
          {dirtyCount > 1 ? <Button title={`Simpan semua (${dirtyCount})`} variant="ghost" onPress={() => void saveAll()} /> : null}
          <IconButton label="Simpan" icon={saving ? <ActivityIndicator size="small" color={t.accent} /> : <Save size={18} color={activeTab?.dirty ? t.accent : t.fgSubtle} />} disabled={!activeTab?.dirty || saving} onPress={() => void save()} />
        </Row>

        {/* tabs */}
        {tabs.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, backgroundColor: t.surface, borderBottomColor: t.line, borderBottomWidth: StyleSheet.hairlineWidth }} contentContainerStyle={{ paddingHorizontal: space(1.5), paddingVertical: space(1), gap: space(1) }}>
            {tabs.map((tab) => {
              const on = tab.path === active;
              return (
                <Pressable key={tab.path} onPress={() => select(tab.path)} onLongPress={() => Alert.alert(tab.name, tab.path)} style={{ flexDirection: "row", alignItems: "center", gap: space(1.5), height: 30, paddingLeft: space(2.5), paddingRight: space(1.5), borderRadius: radius.md, backgroundColor: on ? t.surfaceRaised : "transparent", borderColor: on ? t.line : "transparent", borderWidth: StyleSheet.hairlineWidth }}>
                  <RNText numberOfLines={1} style={{ color: on ? t.fg : t.fgSubtle, fontSize: font.sm, maxWidth: 180 }}>{tab.name}</RNText>
                  <Pressable hitSlop={8} onPress={() => closeTab(tab.path)} accessibilityLabel={"Tutup " + tab.name}>
                    {tab.dirty ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.accent, margin: 3 }} /> : <X size={14} color={t.fgFaint} />}
                  </Pressable>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {error ? <View style={{ padding: space(2) }}><Notice text={error} /></View> : null}

        <View style={{ flex: 1, flexDirection: "row" }}>
          {treeOpen && wide && root !== null ? (
            <View style={{ width: 280, borderRightColor: t.line, borderRightWidth: StyleSheet.hairlineWidth }}>
              <TreePanel root={root} onOpenFile={(p, n) => void openFile(p, n)} />
            </View>
          ) : null}
          <View style={{ flex: 1 }}>
            <View style={{ flex: terminalOpen ? 0.55 : 1 }}>
              <CodeEditorView ref={editor} onReady={() => setReady(true)} onDirty={onDirty} />
              {!activeTab && root !== null ? (
                <View style={[StyleSheet.absoluteFill, { backgroundColor: t.surface, padding: space(6), justifyContent: "center" }]}>
                  <EmptyState title={loadingFile ? "Membuka file…" : "Belum ada file terbuka"} body="Pilih file dari tree atau cari dengan tombol kaca pembesar." />
                  <Row style={{ justifyContent: "center" }}>
                    <Button title="File tree" onPress={() => setTreeOpen(true)} />
                    <Button title="Cari file" onPress={() => setSearchOpen(true)} />
                  </Row>
                </View>
              ) : null}
              {loadingFile && activeTab ? <ActivityIndicator style={{ position: "absolute", top: space(2), right: space(3) }} color={t.fgSubtle} /> : null}
            </View>
            {terminalOpen && root !== null ? (
              <View style={{ flex: 0.45, borderTopColor: t.line, borderTopWidth: StyleSheet.hairlineWidth }}>
                <TerminalPanel scope="project" workspaceRoot={root} />
              </View>
            ) : null}
          </View>
        </View>
      </View>

      {root !== null ? (
        <>
          <Modal visible={treeOpen && !wide && !showChooser} animationType="slide" onRequestClose={() => setTreeOpen(false)}>
            <SafeAreaView style={{ flex: 1, backgroundColor: t.surface }}>
              <TreePanel root={root} onClose={() => setTreeOpen(false)} onOpenFile={(p, n) => { setTreeOpen(false); void openFile(p, n); }} />
            </SafeAreaView>
          </Modal>
          <SearchSheet root={root} visible={searchOpen} onClose={() => setSearchOpen(false)} onOpenFile={(p, n) => void openFile(p, n)} />
          <GitSheet root={root} visible={gitOpen} onClose={() => setGitOpen(false)} />
        </>
      ) : null}
    </KeyboardAvoidingView>
  );
}
