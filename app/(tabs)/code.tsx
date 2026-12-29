/**
 * Code editor laid out like VS Code: title bar with a command-centre box,
 * activity bar (Explorer, Search, Source Control, Terminal), side bar views,
 * editor tabs with file icons, breadcrumbs, CodeMirror (Dark+/Light+ colours),
 * a TERMINAL panel and a status bar. Behaviour is ported from the console's
 * workspace editor: open tabs are stored with the runtime's editor-session API.
 */
import { fonts } from "../../src/theme";
import * as SecureStore from "expo-secure-store";
import { router, useLocalSearchParams } from "expo-router";
import { ArrowUp, ChevronLeft, ChevronRight, Files, Folder, FolderOpen, GitBranch, Minus, Plus, Redo2, Save, Search, SquareTerminal, Undo2, X } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, PanResponder, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { SkeletonRows } from "../../src/ui";
import { RNText } from "../../src/i18n/text";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CodeEditorView, type CodeEditorHandle, type CursorInfo, type VimCommand } from "../../src/editor/CodeEditorView";
import { vimModeLabel, VimKeyBar, VimShortcuts } from "../../src/editor/VimBar";
import { ExplorerView, PanelTitle, ScmView, SearchView, ToolIcon } from "../../src/editor/SidePanels";
import { useVsTheme, type VsTheme } from "../../src/editor/vscode-theme";
import { useResource } from "../../src/hooks/useResource";
import { fileKind } from "../../src/lib/file-icons";
import { timeAgo } from "../../src/lib/format";
import { useSession } from "../../src/session/SessionProvider";
import { projectsApi, workspaceApi, workspaceStateApi } from "../../src/shared/api";
import { errorMessage } from "../../src/shared/http";
import { basename, dirname, displayPath, isHidden, joinPath, previewKindFor } from "../../src/shared/workspace-path";
import { TerminalPanel } from "../../src/terminal/TerminalPanel";

interface Tab { path: string; name: string; dirty: boolean }
type View_ = "explorer" | "search" | "scm";

const rootKey = (instanceId: string | null) => "toolsmith.editorRoot." + (instanceId ?? "none").replace(/[^A-Za-z0-9._-]/g, "_");

/** VS Code "Welcome" style project chooser. */
function Welcome({ vs, onOpen, onCancel }: { vs: VsTheme; onOpen: (path: string, name?: string) => void; onCancel?: () => void }) {
  const { instanceId } = useSession();
  const { width } = useWindowDimensions();
  const twoCol = width >= 980;
  const state = useResource(() => workspaceStateApi.state(), [instanceId]);
  const projects = useResource(() => projectsApi.list(), [instanceId]);
  const [dir, setDir] = useState(".");
  const listing = useResource(() => workspaceApi.list(dir), [instanceId, dir]);
  const folders = (listing.data?.items ?? []).filter((i) => i.type === "directory" && !isHidden(i.name)).sort((a, b) => a.name.localeCompare(b.name));
  const crumbs = dir === "." ? [] : dir.split("/").filter(Boolean);
  const link = "#3794FF";

  const Heading = ({ text, right }: { text: string; right?: React.ReactNode }) => (
    <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 6 }}>
      <RNText style={{ flex: 1, color: vs.tabActiveFg, fontSize: 15, fontWeight: "600" }}>{text}</RNText>
      {right}
    </View>
  );
  const Action = ({ icon, label, onPress }: { icon: React.ReactNode; label: string; onPress: () => void }) => (
    <Pressable onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, height: 34, paddingHorizontal: 8, borderRadius: 5, backgroundColor: pressed ? vs.listHover : "transparent" })}>
      {icon}
      <RNText numberOfLines={1} style={{ color: link, fontSize: 14 }}>{label}</RNText>
    </Pressable>
  );
  const Entry = ({ name, sub, right, onPress }: { name: string; sub?: string; right?: string; onPress: () => void }) => (
    <Pressable onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 5, backgroundColor: pressed ? vs.listHover : "transparent" })}>
      <FolderOpen size={17} color={vs.folder} strokeWidth={1.7} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <RNText numberOfLines={1} style={{ color: link, fontSize: 14 }}>{name}</RNText>
        {sub ? <RNText numberOfLines={1} style={{ color: vs.sideBarTitle, fontSize: 12, marginTop: 1 }}>{sub}</RNText> : null}
      </View>
      {right ? <RNText style={{ color: vs.sideBarTitle, fontSize: 12 }}>{right}</RNText> : null}
    </Pressable>
  );
  const box = { borderWidth: StyleSheet.hairlineWidth, borderColor: vs.border, backgroundColor: vs.sideBar, borderRadius: 6, overflow: "hidden" as const };

  const left = (
    <View style={{ flex: 1, gap: 28, minWidth: 0 }}>
      <View>
        <Heading text="Start" />
        <Action icon={<FolderOpen size={17} color={link} strokeWidth={1.7} />} label="Buka folder Home" onPress={() => onOpen(".")} />
        <Action icon={<Search size={17} color={link} strokeWidth={1.7} />} label="Telusuri folder…" onPress={() => setDir(".")} />
        {onCancel ? <Action icon={<ChevronLeft size={17} color={link} strokeWidth={1.7} />} label="Kembali ke editor" onPress={onCancel} /> : null}
      </View>
      <View>
        <Heading text="Recent" />
        {state.loading && !state.data ? <SkeletonRows rows={4} color={vs.listHover} /> : null}
        {state.data && !state.data.recents.length ? <RNText style={{ color: vs.sideBarTitle, fontSize: 13, paddingHorizontal: 8 }}>Belum ada folder yang dibuka.</RNText> : null}
        {state.data?.recents.slice(0, 8).map((r) => <Entry key={r.path} name={r.name} sub={displayPath(r.path)} right={timeAgo(r.openedAt)} onPress={() => onOpen(r.path, r.name)} />)}
      </View>
      {projects.data?.length ? (
        <View>
          <Heading text="Proyek" />
          {projects.data.map((p) => <Entry key={p.id} name={p.name} sub={displayPath(p.root)} onPress={() => onOpen(p.root, p.name)} />)}
        </View>
      ) : null}
    </View>
  );

  const browser = (
    <View style={{ flex: 1, minWidth: 0 }}>
      <Heading text="Telusuri" />
      <View style={box}>
        {/* path bar */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, height: 38, paddingHorizontal: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: vs.border }}>
          <ToolIcon vs={vs} label="Folder induk" icon={<ArrowUp size={15} color={dir === "." ? vs.indentGuide : vs.sideBarFg} />} onPress={() => { if (dir !== ".") setDir(crumbs.length <= 1 ? "." : dirname(dir)); }} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ alignItems: "center", gap: 2 }}>
            <Pressable onPress={() => setDir(".")}><RNText style={{ color: crumbs.length ? vs.breadcrumbFg : vs.tabActiveFg, fontSize: 13 }}>Home</RNText></Pressable>
            {crumbs.map((c, i) => (
              <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
                <ChevronRight size={13} color={vs.breadcrumbFg} />
                <Pressable onPress={() => setDir(crumbs.slice(0, i + 1).join("/"))}><RNText style={{ color: i === crumbs.length - 1 ? vs.tabActiveFg : vs.breadcrumbFg, fontSize: 13 }}>{c}</RNText></Pressable>
              </View>
            ))}
          </ScrollView>
        </View>
        {/* folders */}
        <ScrollView style={{ maxHeight: twoCol ? 420 : 300 }} nestedScrollEnabled>
          {listing.loading && !listing.data ? <SkeletonRows rows={7} color={vs.listHover} /> : null}
          {listing.error ? <RNText style={{ color: vs.gitD, fontSize: 12, padding: 12 }}>{listing.error}</RNText> : null}
          {folders.map((f) => (
            <Pressable key={f.name} onPress={() => setDir(joinPath(dir, f.name))} style={({ pressed }) => ({ height: 32, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, backgroundColor: pressed ? vs.listHover : "transparent" })}>
              <Folder size={16} color={vs.folder} fill={vs.folder + "33"} strokeWidth={1.7} />
              <RNText numberOfLines={1} style={{ flex: 1, color: vs.sideBarFg, fontSize: 13 }}>{f.name}</RNText>
              <ChevronRight size={14} color={vs.sideBarTitle} />
            </Pressable>
          ))}
          {listing.data && folders.length === 0 ? <RNText style={{ color: vs.sideBarTitle, fontSize: 13, padding: 12 }}>Tidak ada subfolder.</RNText> : null}
        </ScrollView>
        {/* footer */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: vs.border }}>
          <RNText numberOfLines={1} style={{ flex: 1, color: vs.sideBarTitle, fontSize: 12 }}>{displayPath(dir)}</RNText>
          <Pressable onPress={() => onOpen(dir)} style={({ pressed }) => ({ height: 30, paddingHorizontal: 14, borderRadius: 3, justifyContent: "center", backgroundColor: pressed ? "#0062A3" : "#0E639C" })}>
            <RNText style={{ color: "#FFFFFF", fontSize: 13 }}>Buka folder ini</RNText>
          </Pressable>
        </View>
      </View>
    </View>
  );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: vs.editorBg }} contentContainerStyle={{ alignItems: "center", paddingHorizontal: 24, paddingVertical: twoCol ? 56 : 28 }}>
      <View style={{ width: "100%", maxWidth: 1040 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 16, marginBottom: twoCol ? 44 : 28 }}>
          <View style={{ width: 52, height: 52, borderRadius: 10, backgroundColor: vs.sideBar, borderWidth: StyleSheet.hairlineWidth, borderColor: vs.border, alignItems: "center", justifyContent: "center" }}>
            <Files size={26} color={vs.tabActiveTop} strokeWidth={1.6} />
          </View>
          <View style={{ flex: 1 }}>
            <RNText style={{ color: vs.tabActiveFg, fontSize: 28, fontWeight: "300" }}>Editor</RNText>
            <RNText style={{ color: vs.sideBarTitle, fontSize: 14, marginTop: 2 }}>Buka folder sebagai proyek untuk mulai mengedit</RNText>
          </View>
        </View>
        <View style={{ flexDirection: twoCol ? "row" : "column", gap: twoCol ? 48 : 28 }}>
          {left}
          {browser}
        </View>
      </View>
    </ScrollView>
  );
}

function ActivityItem({ vs, icon, active, badge, onPress, label }: { vs: VsTheme; icon: (color: string) => React.ReactNode; active?: boolean; badge?: number; onPress: () => void; label: string }) {
  const color = active ? vs.activityFg : vs.activityInactive;
  return (
    <Pressable accessibilityLabel={label} onPress={onPress} style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center" }}>
      {active ? <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 2, backgroundColor: vs.activityFg }} /> : null}
      {icon(color)}
      {badge ? (
        <View style={{ position: "absolute", right: 7, bottom: 8, minWidth: 16, height: 16, paddingHorizontal: 4, borderRadius: 8, backgroundColor: vs.activityBadge, alignItems: "center", justifyContent: "center" }}>
          <RNText style={{ color: "#fff", fontSize: 9, fontWeight: "700" }}>{badge > 99 ? "99+" : badge}</RNText>
        </View>
      ) : null}
    </Pressable>
  );
}

export default function CodeScreen() {
  const vs = useVsTheme();
  const insets = useSafeAreaInsets();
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
  const [sideView, setSideView] = useState<View_ | null>(wide ? "explorer" : null);
  const [terminalOpen, setTerminalOpen] = useState(false);
  // Panel height as a share of the editor+panel area, dragged from the panel's top edge (like VS Code's sash).
  const [panelShare, setPanelShare] = useState(0.42);
  const splitHeight = useRef(0);
  const dragStart = useRef(0.42);
  const panelShareRef = useRef(panelShare);
  panelShareRef.current = panelShare;
  const sash = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dy) > 4 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { dragStart.current = panelShareRef.current; },
    onPanResponderMove: (_e, g) => {
      const h = splitHeight.current;
      if (h <= 0) return;
      const min = Math.min(0.9, 72 / h); // keep the panel header and a line of terminal
      const max = Math.max(min, 1 - 80 / h); // keep a few editor lines
      setPanelShare(Math.min(max, Math.max(min, dragStart.current - g.dy / h)));
    },
  }), []);
  const [fontSize, setFontSize] = useState(13);
  const [cursor, setCursor] = useState<CursorInfo | null>(null);
  const tabsRef = useRef<Tab[]>([]);
  tabsRef.current = tabs;
  const restoring = useRef(false);
  const [vimOn, setVimOn] = useState(false);
  const [vimMode, setVimMode] = useState("off");
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [panelTab, setPanelTab] = useState<"problems" | "output" | "terminal">("terminal");
  const [output, setOutput] = useState<string[]>([]);
  const log = useCallback((line: string) => {
    const d = new Date();
    const ts = [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, "0")).join(":");
    setOutput((o) => [...o.slice(-199), `[${ts}] ${line}`]);
  }, []);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const git = useResource(() => (root !== null ? workspaceApi.gitStatus(root) : Promise.resolve(null)), [instanceId, root], { intervalMs: 20000, watch: root !== null ? { topic: "/api/workspace/git-status?path=" + encodeURIComponent(root) } : undefined });

  const scheduleSessionSave = useCallback((forRoot: string, nextTabs: Tab[], nextActive: string) => {
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      void workspaceStateApi.saveEditorSession(forRoot, nextTabs.map((x) => x.path), nextActive || null).catch(() => undefined);
    }, 800);
  }, []);

  const openFile = useCallback(async (path: string, name?: string, opts: { focus?: boolean } = {}) => {
    const focus = opts.focus ?? true;
    if (previewKindFor(path)) { router.push({ pathname: "/editor", params: { path } }); return; }
    if (!wide && focus) setSideView(null);
    const existing = tabsRef.current.find((x) => x.path === path);
    if (existing) { if (focus) { setActive(path); editor.current?.open(path); } return; }
    setLoadingFile(true);
    setError(null);
    try {
      const content = await workspaceApi.readFile(path);
      const next = [...tabsRef.current, { path, name: name ?? basename(path), dirty: false }];
      tabsRef.current = next;
      setTabs(next);
      editor.current?.open(path, content, content);
      if (focus) setActive(path);
    } catch (e) {
      setError(errorMessage(e, "Gagal membuka file"));
      log(`Gagal membuka ${path}: ${errorMessage(e, "error")}`);
    } finally {
      setLoadingFile(false);
    }
  }, [wide]);

  const openFolder = useCallback(async (path: string, name?: string) => {
    for (const tab of tabsRef.current) editor.current?.close(tab.path);
    tabsRef.current = [];
    setTabs([]);
    setActive("");
    setCursor(null);
    setRoot(path);
    setChoosing(false);
    setTerminalOpen(false);
    if (wide) setSideView("explorer");
    void SecureStore.setItemAsync(rootKey(instanceId), path).catch(() => undefined);
    log(`Membuka folder ${displayPath(path)}`);
    if (path !== ".") void workspaceStateApi.touchRecent(path, name ?? basename(path)).catch(() => undefined);
    restoring.current = true;
    clearTimeout(saveTimer.current);
    const session = await workspaceStateApi.getEditorSession(path).catch(() => null);
    try {
      for (const tabPath of session?.tabs ?? []) await openFile(tabPath, undefined, { focus: false });
    } finally { restoring.current = false; }
    const restored = tabsRef.current;
    const first = session?.activePath && restored.some((x) => x.path === session.activePath) ? session.activePath : restored[0]?.path ?? "";
    if (first) { setActive(first); editor.current?.open(first); }
  }, [instanceId, openFile, wide]);

  useEffect(() => {
    if (!ready) return;
    (async () => {
      if (params.root) await openFolder(params.root);
      else if (root === null) {
        const last = await SecureStore.getItemAsync(rootKey(instanceId)).catch(() => null);
        if (last) await openFolder(last); else setChoosing(true);
      }
      if (params.file) await openFile(params.file);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, instanceId, params.root, params.file]);

  useEffect(() => { if (root !== null && !restoring.current) scheduleSessionSave(root, tabs, active); }, [root, tabs.map((x) => x.path).join("\n"), active]);

  const select = (path: string) => { setActive(path); editor.current?.open(path); };
  const save = async (path = active) => {
    if (!path) return;
    setSaving(true);
    try {
      const content = (await editor.current?.getContent(path)) ?? "";
      await workspaceApi.writeFile(path, content);
      editor.current?.markSaved(path, content);
      log(`Disimpan ${path}`);
      void git.reload();
    } catch (e) {
      Alert.alert("Gagal menyimpan", errorMessage(e, "Gagal menyimpan file"));
      log(`Gagal menyimpan ${path}: ${errorMessage(e, "error")}`);
    } finally { setSaving(false); }
  };
  const saveAll = async () => { for (const tab of tabsRef.current.filter((x) => x.dirty)) await save(tab.path); };
  const closeTab = (path: string, force = false) => {
    const doClose = () => {
      editor.current?.close(path);
      const index = tabsRef.current.findIndex((x) => x.path === path);
      const next = tabsRef.current.filter((x) => x.path !== path);
      tabsRef.current = next;
      setTabs(next);
      if (active === path) {
        const fallback = next[Math.max(0, index - 1)]?.path ?? "";
        setActive(fallback);
        if (fallback) editor.current?.open(fallback); else setCursor(null);
      }
    };
    const tab = tabsRef.current.find((x) => x.path === path);
    if (tab?.dirty && !force) Alert.alert("Simpan perubahan?", `${tab.name} punya perubahan yang belum disimpan.`, [
      { text: "Batal", style: "cancel" },
      { text: "Jangan simpan", style: "destructive", onPress: doClose },
      { text: "Simpan", onPress: () => void save(path).then(doClose) },
    ]);
    else doClose();
  };
  const onDirty = useCallback((path: string, dirty: boolean) => setTabs((list) => list.map((x) => (x.path === path ? { ...x, dirty } : x))), []);
  const switchProject = () => {
    if (tabsRef.current.some((x) => x.dirty)) {
      Alert.alert("Perubahan belum disimpan", "Simpan semua file sebelum ganti proyek?", [
        { text: "Batal", style: "cancel" },
        { text: "Buang", style: "destructive", onPress: () => setChoosing(true) },
        { text: "Simpan semua", onPress: () => void saveAll().then(() => setChoosing(true)) },
      ]);
    } else setChoosing(true);
  };
  const toggleView = (v: View_) => setSideView((cur) => (cur === v ? null : v));
  useEffect(() => {
    if (!ready) return;
    void SecureStore.getItemAsync("toolsmith.editorVim").then((v) => { if (v === "1") { setVimOn(true); editor.current?.setVim(true); } }).catch(() => undefined);
  }, [ready]);
  const toggleVim = () => {
    const next = !vimOn;
    setVimOn(next);
    editor.current?.setVim(next);
    log(next ? "Mode Vim aktif" : "Mode Vim mati");
    void SecureStore.setItemAsync("toolsmith.editorVim", next ? "1" : "0").catch(() => undefined);
  };
  const onVimCommand = (cmd: VimCommand) => {
    const path = active;
    if (cmd === "write") void save(path);
    else if (cmd === "writeAll") void saveAll();
    else if (cmd === "quit") { if (path) closeTab(path); }
    else if (cmd === "writeQuit") { if (path) void save(path).then(() => closeTab(path, true)); }
    else if (cmd === "quitAll") {
      const dirty = tabsRef.current.filter((x) => x.dirty);
      const all = () => { for (const tab of [...tabsRef.current]) closeTab(tab.path, true); };
      if (dirty.length) Alert.alert("Perubahan belum disimpan", `${dirty.length} file belum disimpan. Tutup semua tanpa menyimpan?`, [{ text: "Batal", style: "cancel" }, { text: "Tutup semua", style: "destructive", onPress: all }]);
      else all();
    }
  };
  const openPanel = (tab: "problems" | "output" | "terminal") => { setPanelTab(tab); setTerminalOpen(true); };
  const zoom = (d: number) => { const n = Math.max(9, Math.min(24, fontSize + d)); setFontSize(n); editor.current?.setFontSize(n); };

  useEffect(() => { if (wide && root !== null) setSideView((v) => v ?? "explorer"); }, [wide, root]);

  const activeTab = tabs.find((x) => x.path === active);
  const dirtyCount = tabs.filter((x) => x.dirty).length;
  const showChooser = choosing || (ready && root === null);
  const relative = (p: string) => (root && root !== "." && p.startsWith(root + "/") ? p.slice(root.length + 1) : p);
  const crumbs = activeTab ? relative(activeTab.path).split("/").filter(Boolean) : [];
  const projectName = root === null ? "Editor" : root === "." ? "Home" : basename(root);
  const changes = git.data?.files.length ?? 0;
  const lang = activeTab ? fileKind(activeTab.name).label : "";

  const side = root !== null && sideView ? (
    <View style={wide
      ? { width: 290, backgroundColor: vs.sideBar, borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: vs.border }
      : { position: "absolute", left: 48, top: 0, bottom: 0, width: Math.min(340, width - 70), backgroundColor: vs.sideBar, zIndex: 20, borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: vs.border, shadowColor: "#000", shadowOpacity: 0.4, shadowRadius: 16, elevation: 16 }}>
      {sideView === "explorer" ? <ExplorerView vs={vs} root={root} activePath={active} onOpenFile={(p, n) => void openFile(p, n)} /> : null}
      {sideView === "search" ? <SearchView vs={vs} root={root} autoFocus onOpenFile={(p, n) => void openFile(p, n)} /> : null}
      {sideView === "scm" ? <ScmView vs={vs} root={root} repo={git.data?.repo ? basename(git.data.repo) : undefined} files={git.data?.files ?? null} error={git.error} loading={git.loading} onRefresh={() => void git.reload()} onOpenDiff={(p) => router.push({ pathname: "/editor", params: { path: p, diff: "1" } })} /> : null}
    </View>
  ) : null;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: vs.editorBg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      {/* title bar with command centre */}
      <View style={{ paddingTop: insets.top, backgroundColor: vs.titleBar }}>
        <View style={{ height: 40, flexDirection: "row", alignItems: "center", paddingHorizontal: 8, gap: 6 }}>
          <View style={{ width: 120, flexDirection: "row", alignItems: "center" }}>
            <Pressable accessibilityLabel="Keluar dari editor" onPress={() => router.navigate("/")} hitSlop={6} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 2, height: 28, paddingHorizontal: 6, borderRadius: 5, backgroundColor: pressed ? vs.listHover : "transparent" })}>
              <ChevronLeft size={18} color={vs.titleFg} />
              <RNText style={{ color: vs.titleFg, fontSize: 13 }}>Overview</RNText>
            </Pressable>
          </View>
          <Pressable onPress={() => (root !== null ? setSideView("search") : setChoosing(true))} style={({ pressed }) => ({ flex: 1, maxWidth: 520, alignSelf: "center", marginHorizontal: "auto", height: 26, borderRadius: 6, borderWidth: 1, borderColor: vs.commandBorder, backgroundColor: pressed ? vs.listHover : vs.commandCenter, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 10 })}>
            <Search size={13} color={vs.titleFg} />
            <RNText numberOfLines={1} style={{ color: vs.titleFg, fontSize: 12 }}>{projectName}</RNText>
          </Pressable>
          <View style={{ width: 120, flexDirection: "row", justifyContent: "flex-end", gap: 2 }}>
            <ToolIcon vs={vs} label="Undo" icon={<Undo2 size={16} color={vs.titleFg} />} onPress={() => editor.current?.undo()} />
            <ToolIcon vs={vs} label="Redo" icon={<Redo2 size={16} color={vs.titleFg} />} onPress={() => editor.current?.redo()} />
            <ToolIcon vs={vs} label="Simpan" icon={saving ? <ActivityIndicator size="small" color={vs.titleFg} /> : <Save size={16} color={activeTab?.dirty ? vs.tabActiveTop : vs.titleFg} />} onPress={() => (dirtyCount > 1 ? void saveAll() : void save())} />
          </View>
        </View>
      </View>

      <View style={{ flex: 1, flexDirection: "row" }}>
        {/* activity bar */}
        <View style={{ width: 48, backgroundColor: vs.activityBar, justifyContent: "space-between" }}>
          <View>
            <ActivityItem vs={vs} label="Explorer" active={sideView === "explorer"} onPress={() => toggleView("explorer")} icon={(c) => <Files size={22} color={c} strokeWidth={1.6} />} />
            <ActivityItem vs={vs} label="Search" active={sideView === "search"} onPress={() => toggleView("search")} icon={(c) => <Search size={22} color={c} strokeWidth={1.6} />} />
            <ActivityItem vs={vs} label="Source Control" active={sideView === "scm"} badge={changes} onPress={() => toggleView("scm")} icon={(c) => <GitBranch size={22} color={c} strokeWidth={1.6} />} />
            <ActivityItem vs={vs} label="Terminal" active={terminalOpen} onPress={() => (terminalOpen && panelTab === "terminal" ? setTerminalOpen(false) : openPanel("terminal"))} icon={(c) => <SquareTerminal size={22} color={c} strokeWidth={1.6} />} />
          </View>
          <View>
            <ActivityItem vs={vs} label="Perkecil huruf" onPress={() => zoom(-1)} icon={(c) => <Minus size={20} color={c} strokeWidth={1.6} />} />
            <ActivityItem vs={vs} label="Perbesar huruf" onPress={() => zoom(1)} icon={(c) => <Plus size={20} color={c} strokeWidth={1.6} />} />
            <ActivityItem vs={vs} label="Ganti proyek" onPress={switchProject} icon={(c) => <FolderOpen size={22} color={c} strokeWidth={1.6} />} />
          </View>
        </View>

        {side}
        {!wide && side ? <Pressable onPress={() => setSideView(null)} style={{ position: "absolute", left: 48, right: 0, top: 0, bottom: 0, zIndex: 10, backgroundColor: "rgba(0,0,0,0.35)" }} /> : null}

        {/* editor group */}
        <View style={{ flex: 1, backgroundColor: vs.editorBg }}>
          {/* tabs */}
          <View style={{ height: 35, backgroundColor: vs.tabsBg }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {tabs.map((tab) => {
                const on = tab.path === active;
                const kind = fileKind(tab.name);
                return (
                  <Pressable key={tab.path} onPress={() => select(tab.path)} onLongPress={() => Alert.alert(tab.name, tab.path)}
                    style={{ height: 35, flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 12, paddingRight: 6, backgroundColor: on ? vs.tabActive : vs.tabInactive, borderRightWidth: 1, borderRightColor: vs.tabBorder, borderTopWidth: on ? 1.5 : 0, borderTopColor: vs.tabActiveTop }}>
                    <kind.Icon size={14} color={kind.color} strokeWidth={1.8} />
                    <RNText numberOfLines={1} style={{ maxWidth: 170, color: on ? vs.tabActiveFg : vs.tabInactiveFg, fontSize: 13, fontStyle: "normal" }}>{tab.name}</RNText>
                    <Pressable accessibilityLabel={"Tutup " + tab.name} hitSlop={6} onPress={() => closeTab(tab.path)} style={{ width: 22, height: 22, borderRadius: 4, alignItems: "center", justifyContent: "center" }}>
                      {tab.dirty ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: on ? vs.tabActiveFg : vs.tabInactiveFg }} /> : <X size={14} color={on ? vs.tabActiveFg : "transparent"} />}
                    </Pressable>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {/* breadcrumbs */}
          {activeTab ? (
            <View style={{ height: 22, flexDirection: "row", alignItems: "center", paddingHorizontal: 12, backgroundColor: vs.editorBg }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ alignItems: "center", gap: 2 }}>
                {crumbs.map((c, i) => {
                  const last = i === crumbs.length - 1;
                  const kind = last ? fileKind(c) : null;
                  return (
                    <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                      {kind ? <kind.Icon size={12} color={kind.color} /> : null}
                      <RNText style={{ color: last ? vs.tabActiveFg : vs.breadcrumbFg, fontSize: 12 }}>{c}</RNText>
                      {!last ? <ChevronRight size={12} color={vs.breadcrumbFg} /> : null}
                    </View>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          {error ? <RNText style={{ color: vs.gitD, fontSize: 12, paddingHorizontal: 12, paddingVertical: 6 }}>{error}</RNText> : null}

          <View style={{ flex: 1 }} onLayout={(e) => { splitHeight.current = e.nativeEvent.layout.height; }}>
          <View style={{ flex: terminalOpen && root !== null ? 1 - panelShare : 1 }}>
            <CodeEditorView ref={editor} onReady={() => setReady(true)} onDirty={onDirty} onCursor={(c) => { if (c.path === active || !active) setCursor(c); }} onVimMode={setVimMode} onVimCommand={onVimCommand} />
            {!activeTab && root !== null && !showChooser ? (
              <View style={[StyleSheet.absoluteFill, { backgroundColor: vs.editorBg, alignItems: "center", justifyContent: "center", gap: 14, padding: 24 }]}>
                {loadingFile ? <View style={{ alignSelf: "stretch", flex: 1 }}><SkeletonRows rows={12} color={vs.listHover} /></View> : (
                  <>
                    <Files size={64} color={vs.indentGuide} strokeWidth={1} />
                    <View style={{ gap: 8 }}>
                      {[["Buka Explorer", () => setSideView("explorer")], ["Cari file", () => setSideView("search")], ["Source Control", () => setSideView("scm")], ["Terminal", () => openPanel("terminal")]].map(([label, fn]) => (
                        <Pressable key={label as string} onPress={fn as () => void}><RNText style={{ color: "#3794FF", fontSize: 13, textAlign: "center" }}>{label as string}</RNText></Pressable>
                      ))}
                    </View>
                  </>
                )}
              </View>
            ) : null}
          </View>

          {/* panel */}
          {terminalOpen && root !== null ? (
            <View style={{ flex: panelShare, borderTopWidth: 1, borderTopColor: vs.panelBorder, backgroundColor: vs.panelBg }}>
              {/* sash: drag the top edge or the header up/down to resize */}
              <View {...sash.panHandlers} accessibilityLabel="Geser untuk mengubah tinggi panel" style={{ position: "absolute", top: -10, left: 0, right: 0, height: 20, zIndex: 5, alignItems: "center", justifyContent: "center" }}>
                <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: vs.sideBarTitle, opacity: 0.5 }} />
              </View>
              <View {...sash.panHandlers} style={{ height: 32, flexDirection: "row", alignItems: "center", paddingLeft: 12, paddingRight: 4 }}>
                {(["problems", "output", "terminal"] as const).map((p) => {
                  const on = panelTab === p;
                  return (
                    <Pressable key={p} onPress={() => setPanelTab(p)} style={{ height: 32, justifyContent: "center", marginRight: 18, borderBottomWidth: on ? 1 : 0, borderBottomColor: vs.panelTitleActive }}>
                      <RNText style={{ color: on ? vs.panelTitleActive : vs.sideBarTitle, fontSize: 11, letterSpacing: 0.5 }}>{p.toUpperCase()}</RNText>
                    </Pressable>
                  );
                })}
                <View style={{ flex: 1 }} />
                <ToolIcon vs={vs} label="Tutup panel" icon={<X size={15} color={vs.sideBarFg} />} onPress={() => setTerminalOpen(false)} />
              </View>
              {panelTab === "problems" ? (
                <View style={{ flex: 1, padding: 12 }}><RNText style={{ color: vs.sideBarFg, fontSize: 13 }}>Tidak ada masalah yang terdeteksi di workspace.</RNText></View>
              ) : null}
              {panelTab === "output" ? (
                <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 12, paddingTop: 4 }}>
                  {output.length ? output.map((line, i) => <RNText key={i} selectable style={{ color: vs.sideBarFg, fontSize: 12, fontFamily: fonts.mono, lineHeight: 18 }}>{line}</RNText>) : <RNText style={{ color: vs.sideBarTitle, fontSize: 13 }}>Belum ada output.</RNText>}
                </ScrollView>
              ) : null}
              <View style={{ flex: panelTab === "terminal" ? 1 : 0, height: panelTab === "terminal" ? undefined : 0, overflow: "hidden" }}>
                <TerminalPanel scope="project" workspaceRoot={root} autoCreate />
              </View>
            </View>
          ) : null}
          </View>
        </View>

        {showChooser ? (
          <View style={[StyleSheet.absoluteFill, { zIndex: 30 }]}>
            <Welcome vs={vs} onOpen={(p, n) => void openFolder(p, n)} onCancel={root !== null ? () => setChoosing(false) : undefined} />
          </View>
        ) : null}
      </View>

      {vimOn && activeTab && !showChooser ? <VimKeyBar vs={vs} onKeys={(k) => editor.current?.vimKeys(k)} onHelp={() => setShortcutsOpen(true)} /> : null}
      <VimShortcuts vs={vs} visible={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      {/* status bar */}
      <View style={{ height: 24 + insets.bottom, paddingBottom: insets.bottom, flexDirection: "row", alignItems: "center", backgroundColor: root === null ? "#68217A" : vs.statusBg, paddingHorizontal: 6 }}>
        <Pressable onPress={() => setSideView("scm")} style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 6, height: 24 }}>
          <GitBranch size={13} color={vs.statusFg} />
          <RNText numberOfLines={1} style={{ color: vs.statusFg, fontSize: 12, maxWidth: 160 }}>{(git.data?.repo ? basename(git.data.repo) : null) ?? (root === null ? "Tidak ada folder" : projectName)}</RNText>
          {changes ? <RNText style={{ color: vs.statusFg, fontSize: 12 }}>· {changes}●</RNText> : null}
        </Pressable>
        {dirtyCount ? <RNText style={{ color: vs.statusFg, fontSize: 12, paddingHorizontal: 6 }}>{dirtyCount} belum disimpan</RNText> : null}
        <Pressable accessibilityLabel="Mode Vim" onPress={toggleVim} onLongPress={() => setShortcutsOpen(true)} style={{ height: 24, justifyContent: "center", paddingHorizontal: 8, backgroundColor: vimOn ? "rgba(255,255,255,0.16)" : "transparent" }}>
          <RNText style={{ color: vs.statusFg, fontSize: 12, fontFamily: vimOn ? fonts.mono : undefined, fontWeight: vimOn ? "700" : "400" }}>{vimOn ? vimModeLabel(vimMode) || "-- NORMAL --" : "Vim: mati"}</RNText>
        </Pressable>
        <View style={{ flex: 1 }} />
        {activeTab && cursor ? <RNText style={{ color: vs.statusFg, fontSize: 12, paddingHorizontal: 6 }}>Ln {cursor.line}, Col {cursor.col}{cursor.selected ? ` (${cursor.selected} dipilih)` : ""}</RNText> : null}
        {activeTab ? <RNText style={{ color: vs.statusFg, fontSize: 12, paddingHorizontal: 6 }}>UTF-8</RNText> : null}
        {activeTab && wide ? <RNText style={{ color: vs.statusFg, fontSize: 12, paddingHorizontal: 6 }}>LF</RNText> : null}
        {activeTab ? <RNText style={{ color: vs.statusFg, fontSize: 12, paddingHorizontal: 6 }}>{lang}</RNText> : null}
        <RNText style={{ color: vs.statusFg, fontSize: 12, paddingHorizontal: 6 }}>{fontSize}px</RNText>
      </View>
    </KeyboardAvoidingView>
  );
}
