/** VS Code-style side bar views: Explorer tree, Search and Source Control. */
import { ChevronDown, ChevronRight, ChevronsDownUp, FilePlus, Folder, FolderOpen, FolderPlus, RefreshCw, X } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { SkeletonRows } from "../ui";
import { tr } from "../i18n";
import { RNText } from "../i18n/text";
import { fileKind } from "../lib/file-icons";
import { attempt } from "../lib/format";
import { workspaceApi, type GitChangeFile } from "../shared/api";
import type { WorkspaceItem } from "../shared/types";
import { basename, dirname, isHidden, joinPath, previewKindFor } from "../shared/workspace-path";
import type { VsTheme } from "./vscode-theme";

const ROW = 26;

export function PanelTitle({ vs, title, actions }: { vs: VsTheme; title: string; actions?: ReactNode }) {
  return (
    <View style={{ height: 38, flexDirection: "row", alignItems: "center", paddingLeft: 16, paddingRight: 8 }}>
      <RNText style={{ flex: 1, color: vs.sideBarTitle, fontSize: 11, fontWeight: "600", letterSpacing: 0.6 }}>{title}</RNText>
      <View style={{ flexDirection: "row", gap: 2 }}>{actions}</View>
    </View>
  );
}

export function ToolIcon({ vs, icon, onPress, label }: { vs: VsTheme; icon: ReactNode; onPress: () => void; label: string }) {
  return (
    <Pressable accessibilityLabel={label} onPress={onPress} hitSlop={4} style={({ pressed }) => ({ width: 28, height: 28, borderRadius: 5, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? vs.listHover : "transparent" })}>
      {icon}
    </Pressable>
  );
}

function InlineInput({ vs, placeholder, onSubmit, onCancel, depth = 0 }: { vs: VsTheme; placeholder: string; onSubmit: (v: string) => void; onCancel: () => void; depth?: number }) {
  const [value, setValue] = useState("");
  return (
    <View style={{ height: ROW + 4, justifyContent: "center", paddingLeft: 8 + depth * 12 + 18, paddingRight: 8 }}>
      <TextInput
        autoFocus value={value} onChangeText={setValue} placeholder={tr(placeholder)} placeholderTextColor={vs.placeholder}
        autoCapitalize="none" autoCorrect={false}
        onSubmitEditing={() => (value.trim() ? onSubmit(value.trim()) : onCancel())}
        onBlur={onCancel}
        style={{ height: ROW, paddingHorizontal: 6, paddingVertical: 0, color: vs.inputFg, backgroundColor: vs.inputBg, borderWidth: 1, borderColor: vs.tabActiveTop, fontSize: 13 }}
      />
    </View>
  );
}

/** Lazy, expandable file tree. */
export function ExplorerView({ vs, root, activePath, onOpenFile }: { vs: VsTheme; root: string; activePath: string; onOpenFile: (path: string, name: string) => void }) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set([root]));
  const [cache, setCache] = useState<Map<string, WorkspaceItem[]>>(new Map());
  const [loading, setLoading] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [selectedDir, setSelectedDir] = useState(root);
  const [creating, setCreating] = useState<"file" | "directory" | null>(null);
  const [showHidden] = useState(false);
  const cacheRef = useRef(cache);
  cacheRef.current = cache;

  const load = useCallback(async (dir: string) => {
    setLoading((s) => new Set(s).add(dir));
    try {
      const data = await workspaceApi.list(dir);
      setCache((c) => new Map(c).set(dir, data.items ?? []));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal membaca folder");
    } finally {
      setLoading((s) => { const n = new Set(s); n.delete(dir); return n; });
    }
  }, []);

  useEffect(() => { setExpanded(new Set([root])); setCache(new Map()); setSelectedDir(root); void load(root); }, [root, load]);

  const toggle = (dir: string) => {
    setSelectedDir(dir);
    setExpanded((s) => {
      const n = new Set(s);
      if (n.has(dir)) n.delete(dir);
      else { n.add(dir); if (!cacheRef.current.has(dir)) void load(dir); }
      return n;
    });
  };

  const refresh = () => { for (const dir of expanded) void load(dir); };
  const collapse = () => setExpanded(new Set([root]));
  const create = (name: string) => {
    const kind = creating!;
    setCreating(null);
    void attempt(async () => {
      const path = joinPath(selectedDir, name);
      await workspaceApi.create(path, kind);
      setExpanded((s) => new Set(s).add(selectedDir));
      await load(selectedDir);
      if (kind === "file") onOpenFile(path, name);
    });
  };

  const sorted = (items: WorkspaceItem[]) => items.filter((i) => showHidden || !isHidden(i.name) || i.name === ".github")
    .sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }) : a.type === "directory" ? -1 : 1));

  const rows: ReactNode[] = [];
  const walk = (dir: string, depth: number) => {
    if (creating && selectedDir === dir) rows.push(<InlineInput key={"new:" + dir} vs={vs} depth={depth} placeholder={creating === "file" ? "nama file" : "nama folder"} onSubmit={create} onCancel={() => setCreating(null)} />);
    for (const item of sorted(cache.get(dir) ?? [])) {
      const path = joinPath(dir, item.name);
      const isDir = item.type === "directory";
      const open = expanded.has(path);
      const active = path === activePath;
      const kind = isDir ? null : fileKind(item.name);
      rows.push(
        <Pressable key={path} onPress={() => (isDir ? toggle(path) : onOpenFile(path, item.name))}
          style={({ pressed }) => ({ height: ROW, flexDirection: "row", alignItems: "center", paddingLeft: 8 + depth * 12, paddingRight: 8, backgroundColor: active ? vs.listActive : pressed ? vs.listHover : "transparent", opacity: item.ignored ? 0.55 : 1 })}>
          {Array.from({ length: depth }, (_, d) => <View key={d} style={{ position: "absolute", left: 8 + d * 12 + 7, top: 0, bottom: 0, width: StyleSheet.hairlineWidth, backgroundColor: vs.indentGuide }} />)}
          <View style={{ width: 18, alignItems: "center" }}>
            {isDir ? (open ? <ChevronDown size={15} color={vs.sideBarFg} /> : <ChevronRight size={15} color={vs.sideBarFg} />) : null}
          </View>
          {kind ? <kind.Icon size={15} color={kind.color} strokeWidth={1.8} /> : open ? <FolderOpen size={15} color={vs.folder} fill={vs.folder + "33"} strokeWidth={1.8} /> : <Folder size={15} color={vs.folder} fill={vs.folder + "33"} strokeWidth={1.8} />}
          <RNText numberOfLines={1} style={{ marginLeft: 6, flex: 1, color: active ? (vs.dark ? "#FFFFFF" : "#000000") : vs.sideBarFg, fontSize: 13 }}>{item.name}</RNText>
          {isDir && loading.has(path) ? <ActivityIndicator size="small" color={vs.sideBarTitle} /> : null}
        </Pressable>,
      );
      if (isDir && open) walk(path, depth + 1);
    }
  };
  walk(root, 0);

  return (
    <View style={{ flex: 1 }}>
      <PanelTitle vs={vs} title="EXPLORER" actions={<>
        <ToolIcon vs={vs} label="File baru" icon={<FilePlus size={16} color={vs.sideBarFg} />} onPress={() => setCreating("file")} />
        <ToolIcon vs={vs} label="Folder baru" icon={<FolderPlus size={16} color={vs.sideBarFg} />} onPress={() => setCreating("directory")} />
        <ToolIcon vs={vs} label="Refresh" icon={<RefreshCw size={15} color={vs.sideBarFg} />} onPress={refresh} />
        <ToolIcon vs={vs} label="Tutup semua folder" icon={<ChevronsDownUp size={16} color={vs.sideBarFg} />} onPress={collapse} />
      </>} />
      <View style={{ height: 24, flexDirection: "row", alignItems: "center", paddingHorizontal: 6, backgroundColor: vs.sectionHeader }}>
        <ChevronDown size={15} color={vs.sideBarFg} />
        <RNText numberOfLines={1} style={{ marginLeft: 2, color: vs.sideBarFg, fontSize: 11, fontWeight: "700", letterSpacing: 0.4 }}>{(root === "." ? "HOME" : basename(root)).toUpperCase()}</RNText>
        {loading.has(root) ? <ActivityIndicator size="small" color={vs.sideBarTitle} style={{ marginLeft: 8 }} /> : null}
      </View>
      {error ? <RNText style={{ color: vs.gitD, fontSize: 12, padding: 10 }}>{error}</RNText> : null}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 24 }}>{rows}</ScrollView>
    </View>
  );
}

const MAX_INDEX_FILES = 2500;
const MAX_INDEX_DIRS = 800;
const MAX_CONTENT_FILES = 400;

/** Search: file names (quick open) or file contents, results grouped per file. */
export function SearchView({ vs, root, onOpenFile, autoFocus }: { vs: VsTheme; root: string; onOpenFile: (path: string, name: string) => void; autoFocus?: boolean }) {
  const [mode, setMode] = useState<"files" | "content">("files");
  const [query, setQuery] = useState("");
  const [files, setFiles] = useState<{ path: string; name: string }[] | null>(null);
  const [indexing, setIndexing] = useState(false);
  const [hits, setHits] = useState<{ path: string; line: number; text: string }[]>([]);
  const [searching, setSearching] = useState(false);
  const run = useRef(0);

  useEffect(() => { setFiles(null); setHits([]); }, [root]);
  useEffect(() => {
    if (files || indexing) return;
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
          if (item.type === "directory") queue.push(path); else found.push({ path, name: item.name });
        }
      }
      setFiles(found);
    })().finally(() => setIndexing(false));
  }, [files, root]);

  const q = query.trim().toLowerCase();
  const rel = (p: string) => (root === "." ? p : p.startsWith(root + "/") ? p.slice(root.length + 1) : p);
  const names = (files ?? []).filter((f) => !q || f.path.toLowerCase().includes(q))
    .sort((a, b) => Number(!a.name.toLowerCase().startsWith(q)) - Number(!b.name.toLowerCase().startsWith(q))).slice(0, 100);

  const searchContent = async () => {
    if (!q || !files) return;
    const id = ++run.current;
    setSearching(true);
    setHits([]);
    const out: { path: string; line: number; text: string }[] = [];
    try {
      for (const f of files.filter((x) => !previewKindFor(x.name)).slice(0, MAX_CONTENT_FILES)) {
        if (id !== run.current || out.length >= 300) break;
        const content = await workspaceApi.readFile(f.path).catch(() => "");
        content.split("\n").forEach((text, i) => { if (out.length < 300 && text.toLowerCase().includes(q)) out.push({ path: f.path, line: i + 1, text: text.trim().slice(0, 160) }); });
        if (id === run.current) setHits([...out]);
      }
    } finally { if (id === run.current) setSearching(false); }
  };

  const grouped = hits.reduce<Record<string, { line: number; text: string }[]>>((acc, h) => { (acc[h.path] ??= []).push(h); return acc; }, {});

  return (
    <View style={{ flex: 1 }}>
      <PanelTitle vs={vs} title="SEARCH" />
      <View style={{ paddingHorizontal: 12, gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: vs.inputBg, borderWidth: 1, borderColor: vs.border, height: 30 }}>
          <TextInput
            autoFocus={autoFocus} value={query} onChangeText={setQuery} placeholder={tr(mode === "files" ? "Cari nama file" : "Cari teks")} placeholderTextColor={vs.placeholder}
            autoCapitalize="none" autoCorrect={false} returnKeyType="search" onSubmitEditing={() => { if (mode === "content") void searchContent(); }}
            style={{ flex: 1, paddingHorizontal: 8, paddingVertical: 0, color: vs.inputFg, fontSize: 13 }}
          />
          {query ? <ToolIcon vs={vs} label="Hapus" icon={<X size={14} color={vs.sideBarFg} />} onPress={() => setQuery("")} /> : null}
        </View>
        <View style={{ flexDirection: "row", gap: 6 }}>
          {(["files", "content"] as const).map((m) => (
            <Pressable key={m} onPress={() => setMode(m)} style={{ paddingHorizontal: 10, height: 24, justifyContent: "center", borderRadius: 3, backgroundColor: mode === m ? vs.listFocus : vs.listHover }}>
              <RNText style={{ color: vs.sideBarFg, fontSize: 12 }}>{m === "files" ? "Nama file" : "Isi file"}</RNText>
            </Pressable>
          ))}
          {mode === "content" ? (
            <Pressable onPress={() => void searchContent()} disabled={!q || !files} style={{ marginLeft: "auto", paddingHorizontal: 10, height: 24, justifyContent: "center", borderRadius: 3, backgroundColor: vs.tabActiveTop, opacity: !q || !files ? 0.5 : 1 }}>
              <RNText style={{ color: "#fff", fontSize: 12 }}>{searching ? "Mencari…" : "Cari"}</RNText>
            </Pressable>
          ) : null}
        </View>
        {indexing ? <RNText style={{ color: vs.sideBarTitle, fontSize: 12 }}>Mengindeks file proyek…</RNText> : null}
        {mode === "content" && hits.length ? <RNText style={{ color: vs.sideBarTitle, fontSize: 12 }}>{hits.length} hasil di {Object.keys(grouped).length} file</RNText> : null}
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingVertical: 6, paddingBottom: 24 }}>
        {mode === "files" ? names.map((f) => {
          const kind = fileKind(f.name);
          return (
            <Pressable key={f.path} onPress={() => onOpenFile(f.path, f.name)} style={({ pressed }) => ({ height: ROW, flexDirection: "row", alignItems: "center", paddingHorizontal: 12, gap: 6, backgroundColor: pressed ? vs.listHover : "transparent" })}>
              <kind.Icon size={15} color={kind.color} strokeWidth={1.8} />
              <RNText numberOfLines={1} style={{ color: vs.sideBarFg, fontSize: 13 }}>{f.name}</RNText>
              <RNText numberOfLines={1} style={{ flex: 1, color: vs.sideBarTitle, fontSize: 11 }}>{dirname(rel(f.path)) === "." ? "" : dirname(rel(f.path))}</RNText>
            </Pressable>
          );
        }) : Object.entries(grouped).map(([path, lines]) => {
          const kind = fileKind(basename(path));
          return (
            <View key={path}>
              <View style={{ height: ROW, flexDirection: "row", alignItems: "center", paddingHorizontal: 12, gap: 6 }}>
                <ChevronDown size={14} color={vs.sideBarFg} />
                <kind.Icon size={15} color={kind.color} strokeWidth={1.8} />
                <RNText numberOfLines={1} style={{ color: vs.sideBarFg, fontSize: 13 }}>{basename(path)}</RNText>
                <RNText numberOfLines={1} style={{ flex: 1, color: vs.sideBarTitle, fontSize: 11 }}>{dirname(rel(path)) === "." ? "" : dirname(rel(path))}</RNText>
                <View style={{ minWidth: 18, height: 16, borderRadius: 8, paddingHorizontal: 5, backgroundColor: vs.listActive, alignItems: "center", justifyContent: "center" }}><RNText style={{ color: vs.sideBarFg, fontSize: 10 }}>{lines.length}</RNText></View>
              </View>
              {lines.map((h) => (
                <Pressable key={h.line} onPress={() => onOpenFile(path, basename(path))} style={({ pressed }) => ({ minHeight: 22, justifyContent: "center", paddingLeft: 40, paddingRight: 12, backgroundColor: pressed ? vs.listHover : "transparent" })}>
                  <RNText numberOfLines={1} style={{ color: vs.sideBarFg, fontSize: 12 }}>
                    <RNText style={{ color: vs.sideBarTitle }}>{h.line}: </RNText>{h.text}
                  </RNText>
                </Pressable>
              ))}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const statusLetter = (f: GitChangeFile) => (f.kind === "untracked" ? "U" : f.kind === "added" ? "A" : f.kind === "deleted" ? "D" : "M");

/** Source Control: changed files with VS Code status letters. */
export function ScmView({ vs, root, repo, files, error, loading, onRefresh, onOpenDiff }: { vs: VsTheme; root: string; repo?: string; files: GitChangeFile[] | null; error?: string | null; loading: boolean; onRefresh: () => void; onOpenDiff: (path: string) => void }) {
  const rel = (p: string) => { const d = dirname(p); const r = root === "." ? d : d === root ? "." : d.startsWith(root + "/") ? d.slice(root.length + 1) : d; return r === "." ? "" : r; };
  const color = (f: GitChangeFile) => (f.kind === "untracked" ? vs.gitU : f.kind === "added" ? vs.gitA : f.kind === "deleted" ? vs.gitD : vs.gitM);
  return (
    <View style={{ flex: 1 }}>
      <PanelTitle vs={vs} title="SOURCE CONTROL" actions={<ToolIcon vs={vs} label="Refresh" icon={<RefreshCw size={15} color={vs.sideBarFg} />} onPress={onRefresh} />} />
      <View style={{ height: 24, flexDirection: "row", alignItems: "center", paddingHorizontal: 6, backgroundColor: vs.sectionHeader }}>
        <ChevronDown size={15} color={vs.sideBarFg} />
        <RNText style={{ marginLeft: 2, flex: 1, color: vs.sideBarFg, fontSize: 11, fontWeight: "700", letterSpacing: 0.4 }}>CHANGES{repo ? " · " + repo : ""}</RNText>
        {files ? <View style={{ minWidth: 18, height: 16, borderRadius: 8, paddingHorizontal: 5, backgroundColor: vs.activityBadge, alignItems: "center", justifyContent: "center" }}><RNText style={{ color: "#fff", fontSize: 10, fontWeight: "600" }}>{files.length}</RNText></View> : null}
      </View>
      {loading && !files ? <SkeletonRows rows={5} color={vs.listHover} /> : null}
      {error ? <RNText style={{ color: vs.sideBarTitle, fontSize: 12, padding: 12 }}>{error}</RNText> : null}
      {files && files.length === 0 ? <RNText style={{ color: vs.sideBarTitle, fontSize: 12, padding: 12 }}>Tidak ada perubahan.</RNText> : null}
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        {files?.map((f) => {
          const kind = fileKind(f.name);
          return (
            <Pressable key={f.path} onPress={() => onOpenDiff(f.path)} style={({ pressed }) => ({ height: ROW, flexDirection: "row", alignItems: "center", paddingLeft: 24, paddingRight: 12, gap: 6, backgroundColor: pressed ? vs.listHover : "transparent" })}>
              <kind.Icon size={15} color={kind.color} strokeWidth={1.8} />
              <RNText numberOfLines={1} style={{ color: f.kind === "deleted" ? vs.gitD : vs.sideBarFg, fontSize: 13, textDecorationLine: f.kind === "deleted" ? "line-through" : "none" }}>{f.name}</RNText>
              <RNText numberOfLines={1} style={{ flex: 1, color: vs.sideBarTitle, fontSize: 11 }}>{rel(f.path)}</RNText>
              <RNText style={{ color: color(f), fontSize: 12, fontWeight: "700", width: 14, textAlign: "right" }}>{statusLetter(f)}</RNText>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
