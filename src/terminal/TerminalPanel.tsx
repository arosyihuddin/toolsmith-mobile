/**
 * Session tabs + the active terminal, like toolsmith-console's Terminal page.
 * "+" creates a session straight away (no folder prompt): general terminals
 * start in the runtime's default folder, project terminals in the project root.
 */
import { Plus, SquareTerminal, X } from "lucide-react-native";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { RNText } from "../i18n/text";
import { useResource } from "../hooks/useResource";
import { attempt } from "../lib/format";
import { useSession } from "../session/SessionProvider";
import { terminalsApi, type TerminalScope } from "../shared/api";
import { font, radius, space, useTheme } from "../theme";
import { Button, EmptyState, Notice } from "../ui";
import { freshTerminals, TerminalView } from "./TerminalView";

const lastActive = new Map<string, string>();

export function TerminalPanel({ scope, workspaceRoot, autoCreate, leading, flat }: { scope: TerminalScope; workspaceRoot?: string; /** Start a session right away when there is none. */ autoCreate?: boolean; /** Rendered before the session tabs (e.g. a back button). */ leading?: ReactNode; /** Terminal-coloured tab strip instead of the app surface. */ flat?: { bg: string; fg: string; dim: string; active: string; line: string } }) {
  const t = useTheme();
  const { instanceId } = useSession();
  const key = `${instanceId}:${scope}:${workspaceRoot ?? ""}`;
  const { data, error, reload, setData } = useResource(() => terminalsApi.list(scope, workspaceRoot), [instanceId, scope, workspaceRoot]);
  const [activeId, setActiveId] = useState<string>(lastActive.get(key) ?? "");
  const [creating, setCreating] = useState(false);
  const terminals = data ?? [];

  useEffect(() => {
    if (!data) return;
    if (!data.some((x) => x.id === activeId)) setActiveId(data[0]?.id ?? "");
  }, [data]);
  useEffect(() => { if (activeId) lastActive.set(key, activeId); }, [key, activeId]);
  const autoStarted = useRef("");

  const create = () => void attempt(async () => {
    setCreating(true);
    try {
      const name = workspaceRoot?.split("/").filter(Boolean).at(-1) || "Project";
      const term = await terminalsApi.create({ scope, ...(workspaceRoot ? { cwd: workspaceRoot, workspaceRoot, title: `${name} Terminal ${terminals.length + 1}` } : {}) });
      freshTerminals.add(term.id);
      setData((list) => [term, ...(list ?? [])]);
      setActiveId(term.id);
    } finally { setCreating(false); }
  });
  useEffect(() => {
    if (!autoCreate || !data || data.length || creating || autoStarted.current === key) return;
    autoStarted.current = key;
    create();
  }, [autoCreate, data, key]);
  const close = (id: string) => void attempt(async () => {
    await terminalsApi.close(id);
    setData((list) => (list ?? []).filter((x) => x.id !== id));
    if (id === activeId) setActiveId(terminals.find((x) => x.id !== id)?.id ?? "");
  });

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: flat?.bg ?? t.canvas, borderBottomColor: flat?.line ?? t.line, borderBottomWidth: StyleSheet.hairlineWidth }}>
        {leading}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ padding: space(1.5), gap: space(1.5), alignItems: "center" }}>
          {terminals.map((term) => {
            const active = term.id === activeId;
            return (
              <Pressable key={term.id} onPress={() => setActiveId(term.id)} style={{ flexDirection: "row", alignItems: "center", gap: space(1.5), paddingLeft: space(2.5), paddingRight: space(1.5), height: 32, borderRadius: radius.md, backgroundColor: active ? flat?.active ?? t.surfaceRaised : "transparent", borderColor: active && !flat ? t.line : "transparent", borderWidth: StyleSheet.hairlineWidth }}>
                <SquareTerminal size={14} color={term.status === "running" ? t.success : t.fgFaint} />
                <RNText numberOfLines={1} style={{ color: active ? flat?.fg ?? t.fg : flat?.dim ?? t.fgSubtle, fontSize: font.sm, maxWidth: 160 }}>{term.title}</RNText>
                <Pressable hitSlop={8} onPress={() => close(term.id)} accessibilityLabel={"Tutup " + term.title}><X size={14} color={flat?.dim ?? t.fgFaint} /></Pressable>
              </Pressable>
            );
          })}
        </ScrollView>
        <Pressable onPress={create} disabled={creating} accessibilityLabel="Terminal baru" style={{ width: 36, height: 32, marginRight: space(1.5), borderRadius: radius.md, borderColor: flat ? "transparent" : t.line, borderWidth: 1, borderStyle: "dashed", alignItems: "center", justifyContent: "center" }}>
          {creating ? <ActivityIndicator size="small" color={flat?.dim ?? t.fgSubtle} /> : <Plus size={16} color={flat?.fg ?? t.fgSubtle} />}
        </Pressable>
      </View>
      {error ? <View style={{ padding: space(3) }}><Notice text={error} /></View> : null}
      {activeId ? (
        <TerminalView key={activeId} id={activeId} onExit={() => void reload()} />
      ) : data ? (
        <View style={{ flex: 1, justifyContent: "center", padding: space(6), gap: space(3) }}>
          <EmptyState title="Belum ada sesi terminal" body={workspaceRoot ? "Terminal proyek berjalan di folder proyek." : undefined} />
          <Button title="Terminal baru" variant="primary" loading={creating} onPress={create} />
        </View>
      ) : null}
    </View>
  );
}
