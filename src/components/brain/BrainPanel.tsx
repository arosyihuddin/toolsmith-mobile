/**
 * Project Brain tab: status, hub/replica pairing, sync queue, conflicts and
 * memory. Mirrors toolsmith-console/src/features/projects/BrainPanel.svelte.
 */
import { ChevronDown, ChevronRight, Database, Link2, RefreshCw } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, AppState, Pressable, View } from "react-native";
import { brainApi, labels, listProjects, states, type Conflict, type Kind, type Peer, type Pending, type Status, type Value } from "../../shared/brain";
import { errorMessage } from "../../shared/http";
import type { Project } from "../../shared/types";
import type { Instance } from "../../session/SessionProvider";
import { space, useTheme } from "../../theme";
import { Badge, Button, Card, Notice, Row, SkeletonList, Text } from "../../ui";
import { BrainConflicts } from "./BrainConflicts";
import { BrainMemory } from "./BrainMemory";
import { BrainConnect } from "./BrainConnect";
import { onRuntimeEvent, onRuntimeReconnect } from "../../lib/runtimeEvents";
import { getRuntime } from "../../shared/connection";

type Review = { notes: string[]; activity: { path: string }[] };
const modes = { local: "Lokal", hub: "Hub", replica: "Replika" } as const;
const trimUrl = (u?: string) => (u ?? "").replace(/\/$/, "");

export function BrainPanel({ project, instance, instances, changed }: { project: Project; instance: Instance; instances: Instance[]; changed: () => void }) {
  const t = useTheme();
  const api = useMemo(() => brainApi(instance.id, project.id), [instance.id, project.id]);
  const [status, setStatus] = useState<Status>();
  const [legacy, setLegacy] = useState(false);
  const [failure, setFailure] = useState("");
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [peers, setPeers] = useState<Peer[]>([]);
  const [pending, setPending] = useState<Pending[]>([]);
  const [review, setReview] = useState<Review>();
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [pairing, setPairing] = useState<"connect">();
  const [actionError, setActionError] = useState("");
  const [connections, setConnections] = useState<Record<string, string>>({});
  const [discovering, setDiscovering] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [showReview, setShowReview] = useState(false);
  const requestId = useRef(0);
  const disposed = useRef(false);
  const latest = useRef({ status, review, busy, legacy, pairing });
  latest.current = { status, review, busy, legacy, pairing };

  const hub = instances.find((i) => trimUrl(i.baseUrl) === trimUrl(status?.endpoint));
  const otherInstances = instances.some((i) => i.id !== instance.id);

  const refresh = useCallback(async () => {
    const id = ++requestId.current;
    const prev = latest.current;
    try {
      const next = await api.status();
      if (disposed.current || id !== requestId.current) return;
      const isLegacy = next.protocol !== 1;
      setLegacy(isLegacy);
      if (isLegacy) return;
      const [conflictList, peerList, queue, reviewItems] = await Promise.all([
        next.conflicts ? api.conflicts() : Promise.resolve([] as Conflict[]),
        next.mode === "hub" ? api.peers() : Promise.resolve([] as Peer[]),
        next.pending ? api.pending() : Promise.resolve([] as Pending[]),
        prev.review && prev.status?.brain === next.brain ? Promise.resolve(prev.review) : api.review(),
      ]);
      if (disposed.current || id !== requestId.current) return;
      if (prev.status?.brain !== next.brain) setConnections({});
      setStatus(next);
      setConflicts(conflictList);
      setPeers(peerList);
      setPending(queue);
      setReview(reviewItems);
      setVersion((v) => v + 1);
      setFailure("");
    } catch (e) {
      if (disposed.current || id !== requestId.current) return;
      const code = e instanceof Error && "status" in e ? Number((e as { status: unknown }).status) : 0;
      setLegacy(!latest.current.status && [404, 405, 501].includes(code));
      setFailure(errorMessage(e, "Gagal memuat Brain."));
    }
  }, [api]);

  useEffect(() => {
    disposed.current = false;
    void refresh();
    // The runtime announces Brain changes and sync state changes; refresh then,
    // once per burst, instead of every few seconds.
    let queued: ReturnType<typeof setTimeout> | null = null;
    const refreshSoon = (data?: unknown) => {
      const changedProject = (data as { project?: string } | undefined)?.project;
      if (changedProject && changedProject !== project.id) return;
      if (queued) return;
      queued = setTimeout(() => {
        queued = null;
        const s = latest.current;
        if (!disposed.current && !s.busy && !s.legacy && !s.pairing) void refresh();
      }, 250);
    };
    // Events come from the active instance only; this panel may show another one.
    const live = getRuntime()?.baseUrl === instance.baseUrl;
    const stopEvents = live ? onRuntimeEvent("brain.updated", refreshSoon) : () => {};
    const stopReconnect = live ? onRuntimeReconnect(() => refreshSoon()) : () => {};
    const onAppState = AppState.addEventListener("change", (state) => { if (state === "active") refreshSoon(); });
    return () => { disposed.current = true; if (queued) clearTimeout(queued); stopEvents(); stopReconnect(); onAppState.remove(); };
  }, [refresh, project.id, instance.baseUrl]);

  // Older runtimes report only replica IDs; find their names on the other instances.
  async function findConnections() {
    if (!status?.brain || discovering) return;
    const brain = status.brain;
    const targets = status.mode === "replica" ? (hub ? [hub] : []) : instances.filter((i) => i.id !== instance.id);
    setDiscovering(true);
    const found: Record<string, string> = {};
    try {
      for (const server of targets) {
        if (disposed.current) return;
        try {
          const { projects } = await listProjects(server.id);
          for (const candidate of projects) {
            if (disposed.current) return;
            const remote = await brainApi(server.id, candidate.id).status();
            if (remote.brain === brain && remote.replica) {
              found[remote.replica] = server.name + " · " + candidate.name;
              if (remote.mode === "hub") found.hub = found[remote.replica];
              break;
            }
          }
        } catch {
          // Offline and older instances are still shown by their IDs.
        }
      }
      if (!disposed.current) setConnections(found);
    } finally {
      setDiscovering(false);
    }
  }

  const updated = () => {
    if (disposed.current) return;
    setPairing(undefined);
    void refresh();
    changed();
  };

  async function perform(action: "retry" | "disconnect" | "revoke" | "recover", target = "") {
    setBusy(true);
    setActionError("");
    try {
      if (action === "disconnect") await api.disconnect();
      else if (action === "revoke") await api.revoke(target);
      else if (action === "recover") await api.recover();
      else await api.retry();
      updated();
    } catch (e) {
      setActionError(errorMessage(e, "Permintaan gagal."));
    } finally {
      setBusy(false);
    }
  }

  function ask(action: "disconnect" | "revoke" | "recover", target = "") {
    const title = { disconnect: "Putuskan tautan?", revoke: "Cabut akses replika?", recover: "Pulihkan sinkronisasi?" }[action];
    let body: string;
    if (action === "revoke") body = `${connections[target] ?? "Replika"} (${target}) akan kehilangan akses ke hub. Salinan lokal tetap tersimpan.`;
    else if (action === "recover") body = "Riwayat lama akan diarsipkan. Brain akan membaca ulang perubahan dari hub dan mempertahankan pekerjaan lokal untuk ditinjau.";
    else {
      body = `${project.name} di ${instance.name} akan kembali ke mode lokal. ${status?.mode === "hub" ? "Semua replika akan kehilangan akses." : "Salinan lokal tetap tersimpan."}`;
      if (status?.pending) body += `\n\n${status.pending} perubahan tertunda hanya disimpan secara lokal.`;
    }
    const label = action === "recover" ? "Pulihkan" : action === "revoke" ? "Cabut" : "Putuskan";
    Alert.alert(title, body, [
      { text: "Batal", style: "cancel" },
      { text: label, style: action === "recover" ? "default" : "destructive", onPress: () => void perform(action, target) },
    ]);
  }

  const resolve = async (conflict: Conflict, value: Value | null) => {
    await api.resolve(conflict, value);
    updated();
  };

  if (legacy) {
    return (
      <Card>
        <Text weight="600">Brain belum tersedia</Text>
        <Text size="sm" tone="muted">Perbarui Toolsmith MCP di {instance.name} ke versi yang mendukung Brain v1. Tab proyek lainnya tetap bisa digunakan.</Text>
        <Button title="Periksa lagi" size="sm" onPress={() => void refresh()} />
      </Card>
    );
  }

  return (
    <>
      {failure ? <Notice text={failure} /> : null}
      {failure ? <Button title="Muat ulang" size="sm" onPress={() => void refresh()} /> : null}
      {!status && !failure ? <><SkeletonList rows={2} /><SkeletonList rows={4} /></> : null}
      {status ? (
        <>
          <Card>
            <Row>
              <Database size={16} color={t.fgMuted} />
              <Text weight="600" numberOfLines={1} style={{ flexShrink: 1 }}>{modes[status.mode]} · {instance.name}</Text>
              {status.state ? <Badge label={states[status.state] ?? status.state} tone={status.state === "ready" ? "success" : "warning"} /> : null}
              <View style={{ flex: 1 }} />
              <Pressable hitSlop={10} accessibilityLabel="Perbarui Brain" onPress={() => void refresh()}><RefreshCw size={16} color={t.fgSubtle} /></Pressable>
            </Row>

            {status.mode === "local" ? (
              <>
                <Text size="sm" tone="muted">Memori proyek tersimpan di instance ini. Hubungkan ke instance lain untuk berbagi dengan proyek di sana.</Text>
                <Row style={{ flexWrap: "wrap" }}>
                  <Button title="Hubungkan ke instance lain" size="sm" disabled={!otherInstances} icon={<Link2 size={14} color={t.accent} />} onPress={() => setPairing("connect")} />
                </Row>
                {!otherInstances ? <Text size="xs" tone="subtle">Tambahkan instance kedua di app ini untuk menghubungkan proyek.</Text> : null}
              </>
            ) : (
              <>
                {status.endpoint ? <Text size="sm">Hub · {connections.hub ?? hub?.name ?? status.endpoint}</Text> : null}
                <Text size="sm" tone="muted">{status.categories?.map((k) => labels[k]).join(" · ")}</Text>
                <View style={{ gap: space(0.5) }}>
                  {status.mode === "replica" ? (
                    <>
                      <Text size="sm" tone="muted">Sinkron terakhir · {status.synced ? new Date(status.synced).toLocaleString("id-ID") : "Belum pernah"}</Text>
                      <Text size="sm" tone="muted">{status.pending} tertunda</Text>
                    </>
                  ) : <Text size="sm" tone="muted">{peers.filter((p) => !p.revoked).length} replika aktif</Text>}
                  <Text size="sm" style={{ color: status.conflicts > 0 ? t.warning : t.fgMuted }}>{status.conflicts} konflik</Text>
                </View>

                <Pressable onPress={() => { const open = !showDetails; setShowDetails(open); if (open) void findConnections(); }}>
                  <Row>
                    {showDetails ? <ChevronDown size={16} color={t.fg} /> : <ChevronRight size={16} color={t.fg} />}
                    <Text size="sm" weight="500">Koneksi dan antrean</Text>
                  </Row>
                </Pressable>
                {showDetails ? (
                  <View style={{ gap: space(2) }}>
                    {discovering ? <Text size="xs" tone="muted">Mencari proyek pasangan…</Text> : null}
                    <Text size="xs" tone="muted" selectable>Brain · {status.brain}</Text>
                    <Text size="xs" tone="muted" selectable>ID lokal · {status.replica}</Text>
                    {peers.map((peer) => (
                      <Row key={peer.replica} style={{ flexWrap: "wrap", paddingTop: space(2), borderTopWidth: 0.5, borderTopColor: t.line }}>
                        <Text size="xs" tone="muted" style={{ flexShrink: 1 }} selectable>{connections[peer.replica] ?? "Replika"} · {peer.replica}</Text>
                        {peer.revoked ? <Badge label="Dicabut" /> : <Button title="Cabut akses" size="sm" variant="danger" onPress={() => ask("revoke", peer.replica)} />}
                      </Row>
                    ))}
                    {!peers.length && status.mode === "hub" ? <Text size="xs" tone="muted">Belum ada instance lain yang terhubung.</Text> : null}
                    {pending.map((entry) => (
                      <Text key={entry.item + entry.revision} size="xs" tone="muted">
                        {labels[entry.item.split(":")[0] as Kind]} · {entry.item.split(":")[1]} · revisi {entry.revision.slice(0, 8)}
                      </Text>
                    ))}
                  </View>
                ) : null}

                <Row style={{ flexWrap: "wrap" }}>
                  {status.mode === "hub" && otherInstances ? <Button title="Hubungkan ke instance lain" size="sm" disabled={busy} icon={<Link2 size={14} color={t.accent} />} onPress={() => setPairing("connect")} /> : null}
                  {status.state === "restore_required" ? <Button title="Pulihkan sinkronisasi" size="sm" onPress={() => ask("recover")} />
                    : status.mode === "replica" ? <Button title={busy ? "Menghubungi…" : "Coba sinkronkan"} size="sm" disabled={busy} onPress={() => void perform("retry")} /> : null}
                  {status.state !== "disconnecting" ? <Button title="Putuskan tautan" size="sm" variant="danger" disabled={busy || !!status.conflicts} onPress={() => ask("disconnect")} /> : null}
                </Row>
                {status.conflicts ? <Text size="xs" style={{ color: t.warning }}>Selesaikan konflik sebelum memutuskan tautan.</Text> : null}
              </>
            )}
            {actionError ? <Notice text={actionError} /> : null}
          </Card>

          {review && (review.notes.length || review.activity.length) ? (
            <Card>
              <Pressable onPress={() => setShowReview((v) => !v)}>
                <Row>
                  {showReview ? <ChevronDown size={16} color={t.warning} /> : <ChevronRight size={16} color={t.warning} />}
                  <Text size="sm" style={{ color: t.warning }}>Periksa referensi di luar proyek</Text>
                </Row>
              </Pressable>
              {showReview ? (
                <>
                  {review.notes.map((id) => <Text key={id} size="xs" tone="muted" selectable>Catatan · {id}</Text>)}
                  {review.activity.map((a, i) => <Text key={a.path + i} size="xs" tone="muted" selectable>{a.path}</Text>)}
                </>
              ) : null}
            </Card>
          ) : null}

          {conflicts.length ? (
            <>
              <Text weight="600" style={{ color: t.warning }}>Konflik</Text>
              <BrainConflicts items={conflicts} resolve={resolve} />
            </>
          ) : null}

          <BrainMemory api={api} version={version} changed={updated} />
        </>
      ) : null}

      {pairing && status ? (
        <BrainConnect instance={instance} instances={instances} project={project} status={status} close={() => setPairing(undefined)} connected={updated} />
      ) : null}
    </>
  );
}
