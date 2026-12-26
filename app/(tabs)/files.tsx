import { router, useLocalSearchParams } from "expo-router";
import { ArrowUp, File as FileIcon, Folder, GitBranch, Plus, Star } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { ActionSheetIOS, Alert, Platform, Pressable, RefreshControl, Switch, View } from "react-native";
import { useResource } from "../../src/hooks/useResource";
import { attempt, bytes, timeAgo } from "../../src/lib/format";
import { useSession } from "../../src/session/SessionProvider";
import { workspaceApi, workspaceStateApi } from "../../src/shared/api";
import type { WorkspaceItem } from "../../src/shared/types";
import { dirname, displayPath, isHidden, joinPath } from "../../src/shared/workspace-path";
import { space, useTheme } from "../../src/theme";
import { Badge, Button, Card, EmptyState, Field, ListRow, Notice, Row, Screen, SearchField, Text } from "../../src/ui";

type Prompt = { kind: "file" | "directory" | "rename" | "move"; item?: WorkspaceItem; value: string } | null;

/** Small cross-platform action menu built on Alert / ActionSheet. */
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

export default function FilesScreen() {
  const t = useTheme();
  const params = useLocalSearchParams<{ path?: string }>();
  const { instanceId } = useSession();
  const [path, setPath] = useState(params.path || ".");
  useEffect(() => { if (params.path) setPath(params.path); }, [params.path]);
  const [showHidden, setShowHidden] = useState(false);
  const [query, setQuery] = useState("");
  const [prompt, setPrompt] = useState<Prompt>(null);
  const [showGit, setShowGit] = useState(false);
  const listing = useResource(() => workspaceApi.list(path), [instanceId, path]);
  const state = useResource(() => workspaceStateApi.state(), [instanceId]);
  const git = useResource(() => (showGit ? workspaceApi.gitStatus(path) : Promise.resolve(null)), [instanceId, path, showGit]);

  const favorites = new Set((state.data?.favorites ?? []).map((f) => f.path));
  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (listing.data?.items ?? [])
      .filter((i) => (showHidden || !isHidden(i.name)) && (!q || i.name.toLowerCase().includes(q)))
      .sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === "directory" ? -1 : 1));
  }, [listing.data, showHidden, query]);

  const open = (item: WorkspaceItem) => {
    const full = joinPath(path, item.name);
    if (item.type === "directory") { setPath(full); setQuery(""); return; }
    router.push({ pathname: "/editor", params: { path: full } });
  };
  const mutate = (action: () => Promise<unknown>) => void attempt(async () => { await action(); await listing.reload(); await state.reload(); });

  const menu = (item: WorkspaceItem) => {
    const full = joinPath(path, item.name);
    showMenu(item.name, [
      { label: "Info", run: () => void attempt(async () => { const s = await workspaceApi.stat(full); Alert.alert(s.name, `${displayPath(s.path)}\n${s.type} · ${bytes(s.size)}\nmode ${s.mode}\ndiubah ${new Date(s.modified).toLocaleString()}\ndibuat ${new Date(s.created).toLocaleString()}${s.children !== undefined ? `\n${s.children} item` : ""}`); }) },
      ...(item.type === "directory"
        ? [{ label: "Buka sebagai proyek di Editor", run: () => router.push({ pathname: "/code", params: { root: full } }) }]
        : [{ label: "Buka di Editor", run: () => router.push({ pathname: "/code", params: { file: full } }) }]),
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

  return (
    <Screen refreshControl={<RefreshControl refreshing={listing.refreshing} onRefresh={listing.refresh} tintColor={t.fgSubtle} />}>
      <Row>
        <Pressable disabled={path === "." || path === "/"} onPress={() => setPath(dirname(path))} hitSlop={8} style={{ opacity: path === "." || path === "/" ? 0.3 : 1 }}>
          <ArrowUp size={20} color={t.fg} />
        </Pressable>
        <Text size="sm" tone="muted" numberOfLines={1} style={{ flex: 1 }} selectable>{displayPath(path)}</Text>
        <Pressable hitSlop={8} onPress={() => setShowGit((v) => !v)}><GitBranch size={18} color={showGit ? t.accent : t.fgSubtle} /></Pressable>
      </Row>
      <SearchField value={query} onChangeText={setQuery} placeholder="Filter di folder ini…" />
      <Row style={{ justifyContent: "space-between" }}>
        <Row><Switch value={showHidden} onValueChange={setShowHidden} /><Text size="sm" tone="subtle">File tersembunyi</Text></Row>
        <Row>
          <Button title="File" icon={<Plus size={16} color={t.fg} />} onPress={() => setPrompt({ kind: "file", value: "" })} />
          <Button title="Folder" icon={<Plus size={16} color={t.fg} />} onPress={() => setPrompt({ kind: "directory", value: "" })} />
        </Row>
      </Row>

      {prompt ? (
        <Card>
          <Field
            label={prompt.kind === "file" ? "Nama file baru" : prompt.kind === "directory" ? "Nama folder baru" : prompt.kind === "rename" ? "Nama baru" : "Pindahkan ke folder"}
            value={prompt.value}
            onChangeText={(v) => setPrompt((p) => (p ? { ...p, value: v } : p))}
            autoFocus
            onSubmitEditing={submitPrompt}
          />
          <Row><Button title="Batal" variant="ghost" onPress={() => setPrompt(null)} /><Button title="OK" variant="primary" onPress={submitPrompt} disabled={!prompt.value.trim()} /></Row>
        </Card>
      ) : null}

      {listing.error ? <Notice text={listing.error} /> : null}

      {showGit && git.data ? (
        <Card>
          <Text weight="600">Perubahan git · {git.data.repo}</Text>
          {git.data.files.length === 0 ? <Text size="sm" tone="subtle">Tidak ada perubahan.</Text> : null}
          {git.data.files.map((f, i) => (
            <ListRow key={f.path} first={i === 0} title={f.name} subtitle={f.path}
              trailing={<Badge label={f.status} tone={f.kind === "added" || f.kind === "untracked" ? "success" : f.kind === "deleted" ? "danger" : "warning"} />}
              onPress={() => router.push({ pathname: "/editor", params: { path: f.path, diff: "1" } })} />
          ))}
        </Card>
      ) : null}
      {showGit && git.error ? <Notice tone="warning" text={git.error} /> : null}

      {listing.data && items.length === 0 ? <EmptyState title="Folder kosong" /> : null}
      {items.length ? (
        <Card>
          {items.map((item, i) => {
            const full = joinPath(path, item.name);
            return (
              <ListRow
                key={item.name}
                first={i === 0}
                icon={item.type === "directory" ? <Folder size={20} color={t.accent} /> : <FileIcon size={20} color={t.fgSubtle} />}
                title={item.name}
                subtitle={`${item.type === "file" ? bytes(item.size) + " · " : ""}${timeAgo(item.modified)}${item.ignored ? " · diabaikan git" : ""}`}
                onPress={() => open(item)}
                onLongPress={() => menu(item)}
                trailing={favorites.has(full) ? <Star size={14} color={t.warning} fill={t.warning} /> : <View />}
              />
            );
          })}
        </Card>
      ) : null}
      <Text size="xs" tone="faint">Tekan lama untuk menu: buka di Editor, info, favorit, sematkan, ganti nama, duplikat, pindahkan, hapus.</Text>
    </Screen>
  );
}
