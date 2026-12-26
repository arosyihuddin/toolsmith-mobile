import { router, Stack, useLocalSearchParams } from "expo-router";
import { Circle, CircleCheck, CircleDot, Pin, PinOff, Trash2 } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Alert, Pressable, RefreshControl, Switch, View } from "react-native";
import { useResource } from "../../src/hooks/useResource";
import { attempt, lines, timeAgo } from "../../src/lib/format";
import { projectsApi, skillsApi } from "../../src/shared/api";
import type { ProjectNote, ProjectTodo, ProjectTodoStatus } from "../../src/shared/types";
import { space, useTheme } from "../../src/theme";
import { Badge, Button, Card, CodeInput, Field, ListRow, Loading, Mono, Notice, Row, Screen, Segmented, Text } from "../../src/ui";

type Tab = "overview" | "todos" | "notes" | "activity" | "docs" | "skills";
const nextStatus: Record<ProjectTodoStatus, ProjectTodoStatus> = { pending: "in_progress", in_progress: "completed", completed: "pending" };

function TodoIcon({ status }: { status: ProjectTodoStatus }) {
  const t = useTheme();
  if (status === "completed") return <CircleCheck size={20} color={t.success} />;
  if (status === "in_progress") return <CircleDot size={20} color={t.warning} />;
  return <Circle size={20} color={t.fgFaint} />;
}

function NoteCard({ note, onPin, onRemove }: { note: ProjectNote; onPin: () => void; onRemove: () => void }) {
  const t = useTheme();
  return (
    <Card>
      <Row style={{ justifyContent: "space-between" }}>
        <Row style={{ flexShrink: 1 }}>
          <Badge label={note.kind} tone={note.kind === "handoff" ? "info" : "default"} />
          <Text size="xs" tone="faint">{note.agent} · {timeAgo(note.createdAt)}</Text>
        </Row>
        <Row style={{ gap: space(4) }}>
          <Pressable hitSlop={10} onPress={onPin}>{note.pinned ? <PinOff size={16} color={t.accent} /> : <Pin size={16} color={t.fgSubtle} />}</Pressable>
          <Pressable hitSlop={10} onPress={onRemove}><Trash2 size={16} color={t.fgSubtle} /></Pressable>
        </Row>
      </Row>
      <Text size="sm">{note.summary}</Text>
      {note.done.length ? <Text size="xs" tone="subtle">Selesai: {note.done.join(" · ")}</Text> : null}
      {note.next.length ? <Text size="xs" tone="subtle">Berikutnya: {note.next.join(" · ")}</Text> : null}
      {note.files.length ? <Text size="xs" tone="faint" numberOfLines={3}>File: {note.files.join(", ")}</Text> : null}
    </Card>
  );
}

export default function ProjectDetailScreen() {
  const t = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, refreshing, refresh, reload } = useResource(() => projectsApi.get(id), [id]);
  const skills = useResource(() => skillsApi.forProject(id), [id]);
  const [tab, setTab] = useState<Tab>("overview");
  const [name, setName] = useState("");
  const [summary, setSummary] = useState("");
  const [todo, setTodo] = useState("");
  const [note, setNote] = useState({ summary: "", next: "", done: "" });

  useEffect(() => { if (data) { setName(data.project.name); setSummary(data.project.summary); } }, [data?.project.updatedAt]);

  if (!data && !error) return <Loading />;
  const p = data?.project;
  const mutate = (action: () => Promise<unknown>) => void attempt(async () => { await action(); await reload(); });

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.fgSubtle} />}>
      <Stack.Screen options={{ title: p?.name ?? "Proyek" }} />
      {error ? <Notice text={error} /> : null}
      {data && p ? (
        <>
          <Segmented<Tab> value={tab} onChange={setTab} options={[
            { value: "overview", label: "Ringkasan" },
            { value: "todos", label: `Todo (${data.todos.filter((x) => x.status !== "completed").length})` },
            { value: "notes", label: `Catatan (${data.notes.length})` },
            { value: "activity", label: "Aktivitas" },
            { value: "docs", label: "Dokumen repo" },
            { value: "skills", label: "Skill" },
          ]} />

          {tab === "overview" ? (
            <>
              <Card>
                <Text size="xs" tone="faint" selectable>{p.root}</Text>
                <Field label="Nama" value={name} onChangeText={setName} />
                <Text size="sm" tone="muted" weight="500">Ringkasan proyek</Text>
                <CodeInput value={summary} onChangeText={setSummary} style={{ fontFamily: undefined, fontSize: 14 }} />
                {p.summaryUpdatedAt ? <Text size="xs" tone="faint">Diubah {timeAgo(p.summaryUpdatedAt)}{p.summaryUpdatedBy ? " oleh " + p.summaryUpdatedBy : ""}</Text> : null}
                <Button title="Simpan" variant="primary" disabled={name === p.name && summary === p.summary} onPress={() => mutate(() => projectsApi.update(id, { name: name.trim(), summary }))} />
              </Card>
              <Card>
                <Text weight="600">AGENTS.md</Text>
                <Text size="sm" tone="subtle">Tulis ringkasan, todo, dan catatan terbaru ke AGENTS.md di root proyek supaya agent lain bisa membacanya.</Text>
                <Button title="Simpan ke AGENTS.md" onPress={() => void attempt(async () => { const r = await projectsApi.saveToAgentsMd(id); Alert.alert("AGENTS.md", `${r.created ? "Dibuat" : "Diperbarui"}: ${r.file}`); })} />
              </Card>
              <Button title="Hapus proyek" variant="danger" onPress={() => Alert.alert("Hapus proyek?", "Konteks proyek (catatan, todo, aktivitas) akan dihapus. File di folder tidak disentuh.", [
                { text: "Batal", style: "cancel" },
                { text: "Hapus", style: "destructive", onPress: () => void attempt(async () => { await projectsApi.remove(id); router.back(); }) },
              ])} />
            </>
          ) : null}

          {tab === "todos" ? (
            <>
              <Card>
                <Row>
                  <View style={{ flex: 1 }}><Field label="Todo baru" value={todo} onChangeText={setTodo} autoCapitalize="sentences" onSubmitEditing={() => todo.trim() && mutate(async () => { await projectsApi.addTodo(id, todo.trim()); setTodo(""); })} /></View>
                </Row>
                <Button title="Tambah" disabled={!todo.trim()} onPress={() => mutate(async () => { await projectsApi.addTodo(id, todo.trim()); setTodo(""); })} />
              </Card>
              <Card>
                {data.todos.length === 0 ? <Text tone="subtle">Belum ada todo.</Text> : null}
                {[...data.todos].sort((a, b) => a.position - b.position).map((x: ProjectTodo, i) => (
                  <ListRow
                    key={x.id}
                    first={i === 0}
                    icon={<Pressable hitSlop={8} onPress={() => mutate(() => projectsApi.updateTodo(id, x.id, { status: nextStatus[x.status] }))}><TodoIcon status={x.status} /></Pressable>}
                    title={x.title}
                    subtitle={x.updatedBy ? `${x.updatedBy} · ${timeAgo(x.updatedAt)}` : timeAgo(x.updatedAt)}
                    trailing={<Pressable hitSlop={10} onPress={() => mutate(() => projectsApi.removeTodo(id, x.id))}><Trash2 size={16} color={t.fgSubtle} /></Pressable>}
                  />
                ))}
              </Card>
              <Text size="xs" tone="faint">Ketuk ikon bulat untuk mengganti status: belum → dikerjakan → selesai.</Text>
            </>
          ) : null}

          {tab === "notes" ? (
            <>
              <Card>
                <Text weight="600">Catatan handoff</Text>
                <CodeInput value={note.summary} onChangeText={(v) => setNote((n) => ({ ...n, summary: v }))} placeholder="Ringkasan" style={{ minHeight: 80, fontFamily: undefined, fontSize: 14 }} />
                <CodeInput value={note.done} onChangeText={(v) => setNote((n) => ({ ...n, done: v }))} placeholder="Yang sudah selesai (satu per baris)" style={{ minHeight: 60 }} />
                <CodeInput value={note.next} onChangeText={(v) => setNote((n) => ({ ...n, next: v }))} placeholder="Langkah berikutnya (satu per baris)" style={{ minHeight: 60 }} />
                <Button title="Tambah catatan" disabled={!note.summary.trim()} onPress={() => mutate(async () => { await projectsApi.addNote(id, { summary: note.summary.trim(), done: lines(note.done), next: lines(note.next) }); setNote({ summary: "", next: "", done: "" }); })} />
              </Card>
              {[...data.notes].sort((a, b) => Number(b.pinned) - Number(a.pinned)).map((n) => (
                <NoteCard key={n.id} note={n}
                  onPin={() => mutate(() => projectsApi.updateNote(id, n.id, { pinned: !n.pinned }))}
                  onRemove={() => Alert.alert("Hapus catatan?", n.summary.slice(0, 120), [{ text: "Batal", style: "cancel" }, { text: "Hapus", style: "destructive", onPress: () => mutate(() => projectsApi.removeNote(id, n.id)) }])} />
              ))}
            </>
          ) : null}

          {tab === "activity" ? (
            <Card>
              {data.activity.length === 0 ? <Text tone="subtle">Belum ada aktivitas.</Text> : null}
              {data.activity.map((a, i) => (
                <ListRow key={a.id} first={i === 0} title={`${a.agent} · ${a.action}`} subtitle={[a.detail, a.path, timeAgo(a.createdAt)].filter(Boolean).join(" · ")} />
              ))}
            </Card>
          ) : null}

          {tab === "docs" ? (
            data.repoDocs.length === 0 ? <Text tone="subtle">Tidak ada dokumen repo (README, AGENTS.md, dll.).</Text> : data.repoDocs.map((d) => (
              <Card key={d.file}>
                <Text weight="600">{d.file}{d.truncated ? " (terpotong)" : ""}</Text>
                <Mono text={d.content} maxLines={80} />
              </Card>
            ))
          ) : null}

          {tab === "skills" ? (
            <Card>
              {skills.error ? <Notice text={skills.error} /> : null}
              {(skills.data ?? []).map((s, i) => (
                <ListRow
                  key={s.name}
                  first={i === 0}
                  title={s.name}
                  subtitle={`${s.description}${s.override === null ? " · mengikuti default" : " · diatur khusus"}`}
                  trailing={<Switch value={s.enabled} onValueChange={(v) => void attempt(async () => { await skillsApi.setForProject(id, s.name, v === s.enabledByDefault ? null : v); await skills.reload(); })} />}
                />
              ))}
              {skills.data?.length === 0 ? <Text tone="subtle">Belum ada skill.</Text> : null}
            </Card>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}
