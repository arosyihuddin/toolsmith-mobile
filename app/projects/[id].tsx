import { router, Stack, useLocalSearchParams } from "expo-router";
import { Circle, CircleCheck, CircleDot, FileText, Pencil, Pin, PinOff, Plus, Trash2 } from "lucide-react-native";
import { useState, type ReactNode } from "react";
import { Alert, Pressable, RefreshControl, View } from "react-native";
import { BrainPanel } from "../../src/components/brain/BrainPanel";
import { useLiveReload } from "../../src/hooks/useLiveReload";
import { useResource } from "../../src/hooks/useResource";
import { attempt, lines, timeAgo } from "../../src/lib/format";
import { useSession } from "../../src/session/SessionProvider";
import { projectsApi, skillsApi } from "../../src/shared/api";
import type { ProjectNote, ProjectTodo, ProjectTodoStatus } from "../../src/shared/types";
import { space, useTheme } from "../../src/theme";
import { FormSheet } from "../../src/ui/FormSheet";
import { HeaderActions } from "../../src/ui/HeaderActions";
import { Badge, Button, Card, CodeInput, EmptyState, Field, ListRow, Loading, Mono, Notice, Row, Screen, Segmented, Text, Switch } from "../../src/ui";

type Tab = "overview" | "brain" | "notes" | "todos" | "skills" | "activity";
type Sheet = "edit" | "todo" | "note";
const nextStatus: Record<ProjectTodoStatus, ProjectTodoStatus> = { pending: "in_progress", in_progress: "completed", completed: "pending" };
const emptyNote = { summary: "", next: "", done: "" };

function TodoIcon({ status }: { status: ProjectTodoStatus }) {
  const t = useTheme();
  if (status === "completed") return <CircleCheck size={20} color={t.success} />;
  if (status === "in_progress") return <CircleDot size={20} color={t.warning} />;
  return <Circle size={20} color={t.fgFaint} />;
}

/** Section title with an optional action on the right, the same on every tab. */
function SectionHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <Row style={{ justifyContent: "space-between", alignItems: "center" }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text weight="600" size="md">{title}</Text>
        {subtitle ? <Text size="xs" tone="subtle">{subtitle}</Text> : null}
      </View>
      {action}
    </Row>
  );
}

function AddButton({ onPress, title = "Tambah" }: { onPress: () => void; title?: string }) {
  const t = useTheme();
  return <Button title={title} size="sm" variant="primary" icon={<Plus size={15} color={t.accentFg} />} onPress={onPress} />;
}

function NoteCard({ note, onPin, onRemove }: { note: ProjectNote; onPin: () => void; onRemove: () => void }) {
  const t = useTheme();
  return (
    <Card>
      <Row style={{ justifyContent: "space-between" }}>
        <Row style={{ flexShrink: 1 }}>
          <Badge label={note.kind} tone={note.kind === "handoff" ? "info" : "default"} />
          {note.pinned ? <Badge label="Disematkan" tone="warning" /> : null}
          <Text size="xs" tone="faint" numberOfLines={1} style={{ flexShrink: 1 }}>{note.agent} · {timeAgo(note.createdAt)}</Text>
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
  const { activeInstance, instances } = useSession();
  const { data, error, refreshing, refresh, reload } = useResource(() => projectsApi.get(id), [id]);
  const skills = useResource(() => skillsApi.forProject(id), [id]);
  // Live: todos, handoffs and the summary change as agents work. Events name the project they touch.
  useLiveReload(["project.updated", "brain.updated"], reload, (d) => {
    const project = d && typeof d === "object" ? (d as { project?: string }).project : undefined;
    return !project || project === id;
  }, [id]);
  const [tab, setTab] = useState<Tab>("overview");
  const [sheet, setSheet] = useState<Sheet>();
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [summary, setSummary] = useState("");
  const [todo, setTodo] = useState("");
  const [note, setNote] = useState(emptyNote);

  if (!data && !error) return <Loading />;
  const p = data?.project;
  const mutate = (action: () => Promise<unknown>) => void attempt(async () => { await action(); await reload(); });
  /** Runs a sheet's save; the sheet closes only when it succeeds. */
  const submit = (action: () => Promise<unknown>) => void attempt(async () => {
    setBusy(true);
    try { await action(); setSheet(undefined); await reload(); } finally { setBusy(false); }
  });
  const openEdit = () => { if (!p) return; setName(p.name); setSummary(p.summary); setSheet("edit"); };
  const openTodo = () => { setTodo(""); setSheet("todo"); };
  const openNote = () => { setNote(emptyNote); setSheet("note"); };
  const confirmRemove = (title: string, body: string, run: () => Promise<unknown>) =>
    Alert.alert(title, body, [{ text: "Batal", style: "cancel" }, { text: "Hapus", style: "destructive", onPress: () => mutate(run) }]);

  const openTodos = data ? data.todos.filter((x) => x.status !== "completed").length : 0;
  const removeProject = () => Alert.alert("Hapus proyek?", "Konteks proyek (catatan, todo, aktivitas) akan dihapus. File di folder tidak disentuh.", [
    { text: "Batal", style: "cancel" },
    { text: "Hapus", style: "destructive", onPress: () => void attempt(async () => { await projectsApi.remove(id); router.back(); }) },
  ]);
  const TODO_GROUPS: { status: ProjectTodoStatus; title: string }[] = [
    { status: "in_progress", title: "Sedang dikerjakan" },
    { status: "pending", title: "Belum dikerjakan" },
    { status: "completed", title: "Selesai" },
  ];

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.fgSubtle} />}>
      <Stack.Screen options={{
        title: p?.name ?? "Proyek",
        headerRight: p ? () => <HeaderActions actions={[
          { icon: Pencil, label: "Sunting proyek", onPress: openEdit },
          { icon: Trash2, label: "Hapus proyek", tone: "danger", onPress: removeProject },
        ]} /> : undefined,
      }} />
      {error ? <Notice text={error} /> : null}
      {data && p ? (
        <>
          <Segmented<Tab> value={tab} onChange={setTab} options={[
            { value: "overview", label: "Ringkasan" },
            { value: "brain", label: "Brain" },
            { value: "notes", label: `Serah terima (${data.notes.length})` },
            { value: "todos", label: `Todo (${openTodos})` },
            { value: "skills", label: "Skill" },
            { value: "activity", label: "Aktivitas" },
          ]} />

          {tab === "overview" ? (
            <>
              <SectionHeader title={p.name} subtitle={p.root} />
              <Card>
                <Text size="sm" tone="muted" weight="500">Ringkasan proyek</Text>
                {p.summary.trim() ? <Text size="sm" selectable>{p.summary}</Text> : <Text size="sm" tone="subtle">Belum ada ringkasan. Ketuk ikon pensil di atas untuk menulisnya.</Text>}
                {p.summaryUpdatedAt ? <Text size="xs" tone="faint">Diubah {timeAgo(p.summaryUpdatedAt)}{p.summaryUpdatedBy ? " oleh " + p.summaryUpdatedBy : ""}</Text> : null}
                <Button title="Simpan juga ke AGENTS.md" size="sm" icon={<FileText size={14} color={t.accent} />} disabled={!p.summary.trim()} onPress={() => Alert.alert(
                  "Simpan ringkasan ke AGENTS.md?",
                  "Ringkasan ditulis ke AGENTS.md di folder proyek, di antara penanda Toolsmith. Bagian lain file itu tidak diubah. Perubahan ini akan ikut terlihat di git.",
                  [{ text: "Batal", style: "cancel" }, { text: "Simpan", onPress: () => void attempt(async () => { const r = await projectsApi.saveToAgentsMd(id); Alert.alert(r.created ? "AGENTS.md dibuat" : "AGENTS.md diperbarui", r.file); await reload(); }) }],
                )} />
              </Card>
              {data.repoDocs.length ? <SectionHeader title="Dokumen repo" subtitle="Dibaca dari folder proyek, hanya baca" /> : null}
              {data.repoDocs.map((d) => (
                <Card key={d.file}>
                  <Row><FileText size={15} color={t.fgMuted} /><Text weight="600">{d.file}{d.truncated ? " (terpotong)" : ""}</Text></Row>
                  <Mono text={d.content} maxLines={80} />
                </Card>
              ))}
            </>
          ) : null}

          {tab === "brain" && activeInstance ? (
            <BrainPanel key={activeInstance.id + p.id} project={p} instance={activeInstance} instances={instances} changed={() => void reload()} />
          ) : null}

          {tab === "notes" ? (
            <>
              <SectionHeader title="Serah terima" subtitle="Catatan handoff antar agent" action={<AddButton onPress={openNote} />} />
              {data.notes.length === 0 ? <EmptyState title="Belum ada serah terima" body="Catat apa yang sudah selesai dan langkah berikutnya untuk agent lain." /> : null}
              {[...data.notes].sort((a, b) => Number(b.pinned) - Number(a.pinned)).map((n) => (
                <NoteCard key={n.id} note={n}
                  onPin={() => mutate(() => projectsApi.updateNote(id, n.id, { pinned: !n.pinned }))}
                  onRemove={() => confirmRemove("Hapus catatan?", n.summary.slice(0, 120), () => projectsApi.removeNote(id, n.id))} />
              ))}
            </>
          ) : null}

          {tab === "todos" ? (
            <>
              <SectionHeader title="Todo" subtitle={`${data.todos.filter((x) => x.status === "in_progress").length} dikerjakan · ${data.todos.filter((x) => x.status === "pending").length} belum · ${data.todos.length - openTodos} selesai`} action={<AddButton onPress={openTodo} />} />
              {data.todos.length === 0 ? <EmptyState title="Belum ada todo" body="Tambahkan pekerjaan yang perlu diselesaikan di proyek ini." /> : (
                <>
                  {TODO_GROUPS.map((g) => {
                    const items = data.todos.filter((x) => x.status === g.status).sort((a, b) => a.position - b.position);
                    if (!items.length) return null;
                    return (
                      <View key={g.status} style={{ gap: space(2) }}>
                        <Row style={{ paddingHorizontal: space(1) }}>
                          <TodoIcon status={g.status} />
                          <Text size="sm" weight="600" style={{ flex: 1 }}>{g.title}</Text>
                          <Text size="xs" tone="faint">{items.length}</Text>
                        </Row>
                        <Card>
                          {items.map((x: ProjectTodo, i) => (
                            <ListRow
                              key={x.id}
                              first={i === 0}
                              icon={<Pressable hitSlop={8} onPress={() => mutate(() => projectsApi.updateTodo(id, x.id, { status: nextStatus[x.status] }))}><TodoIcon status={x.status} /></Pressable>}
                              title={x.title}
                              subtitle={x.updatedBy ? `${x.updatedBy} · ${timeAgo(x.updatedAt)}` : timeAgo(x.updatedAt)}
                              trailing={<Pressable hitSlop={10} onPress={() => confirmRemove("Hapus todo?", x.title, () => projectsApi.removeTodo(id, x.id))}><Trash2 size={16} color={t.fgSubtle} /></Pressable>}
                            />
                          ))}
                        </Card>
                      </View>
                    );
                  })}
                </>
              )}
              {data.todos.length ? <Text size="xs" tone="faint">Ketuk ikon bulat untuk mengganti status: belum → dikerjakan → selesai.</Text> : null}
            </>
          ) : null}

          {tab === "skills" ? (
            <>
              <SectionHeader title="Skill" subtitle="Skill aktif muncul di project_context dan skill_list untuk proyek ini." />
              {skills.error ? <Notice text={skills.error} /> : null}
              {skills.data?.length === 0 ? <EmptyState title="Belum ada skill" /> : null}
              {skills.data?.length ? (
                <Card>
                  {skills.data.map((s, i) => (
                    <ListRow
                      key={s.name}
                      first={i === 0}
                      title={s.name}
                      subtitle={`${s.description}${s.override === null ? " · mengikuti default" : " · diatur khusus"}`}
                      trailing={<Switch value={s.enabled} onValueChange={(v) => void attempt(async () => { await skillsApi.setForProject(id, s.name, v === s.enabledByDefault ? null : v); await skills.reload(); })} />}
                    />
                  ))}
                </Card>
              ) : null}
            </>
          ) : null}

          {tab === "activity" ? (
            <>
              <SectionHeader title="Aktivitas" subtitle="Yang dilakukan agent di proyek ini" />
              {data.activity.length === 0 ? <EmptyState title="Belum ada aktivitas" /> : (
                <Card>
                  {data.activity.map((a, i) => (
                    <ListRow key={a.id} first={i === 0} title={`${a.agent} · ${a.action}`} subtitle={[a.detail, a.path, timeAgo(a.createdAt)].filter(Boolean).join(" · ")} />
                  ))}
                </Card>
              )}
            </>
          ) : null}

          <FormSheet visible={sheet === "edit"} title="Sunting proyek" onClose={() => setSheet(undefined)} confirmLabel="Simpan" busy={busy}
            confirmDisabled={!name.trim() || (name === p.name && summary === p.summary)}
            onConfirm={() => submit(() => projectsApi.update(id, { name: name.trim(), summary }))}>
            <Field label="Nama" value={name} onChangeText={setName} />
            <View style={{ gap: space(1.5) }}>
              <Text size="sm" tone="muted" weight="500">Ringkasan proyek</Text>
              <CodeInput value={summary} onChangeText={setSummary} style={{ minHeight: 180, fontFamily: undefined, fontSize: 14 }} />
            </View>
          </FormSheet>

          <FormSheet visible={sheet === "todo"} title="Todo baru" onClose={() => setSheet(undefined)} confirmLabel="Tambah" busy={busy}
            confirmDisabled={!todo.trim()} onConfirm={() => submit(() => projectsApi.addTodo(id, todo.trim()))}>
            <Field label="Judul" value={todo} onChangeText={setTodo} autoCapitalize="sentences" autoFocus
              onSubmitEditing={() => { if (todo.trim()) submit(() => projectsApi.addTodo(id, todo.trim())); }} />
          </FormSheet>

          <FormSheet visible={sheet === "note"} title="Serah terima baru" onClose={() => setSheet(undefined)} confirmLabel="Tambah" busy={busy}
            confirmDisabled={!note.summary.trim()}
            onConfirm={() => submit(() => projectsApi.addNote(id, { summary: note.summary.trim(), done: lines(note.done), next: lines(note.next) }))}>
            <View style={{ gap: space(1.5) }}>
              <Text size="sm" tone="muted" weight="500">Ringkasan</Text>
              <CodeInput value={note.summary} onChangeText={(v) => setNote((n) => ({ ...n, summary: v }))} style={{ minHeight: 100, fontFamily: undefined, fontSize: 14 }} />
            </View>
            <View style={{ gap: space(1.5) }}>
              <Text size="sm" tone="muted" weight="500">Yang sudah selesai (satu per baris)</Text>
              <CodeInput value={note.done} onChangeText={(v) => setNote((n) => ({ ...n, done: v }))} style={{ minHeight: 70 }} />
            </View>
            <View style={{ gap: space(1.5) }}>
              <Text size="sm" tone="muted" weight="500">Langkah berikutnya (satu per baris)</Text>
              <CodeInput value={note.next} onChangeText={(v) => setNote((n) => ({ ...n, next: v }))} style={{ minHeight: 70 }} />
            </View>
          </FormSheet>
        </>
      ) : null}
    </Screen>
  );
}
