/** Brain conflicts: compare versions and save a resolution (console BrainConflicts). */
import { useState } from "react";
import { Pressable, View } from "react-native";
import { labels, type Conflict, type Revision, type Value } from "../../shared/brain";
import { errorMessage } from "../../shared/http";
import { radius, space, useTheme } from "../../theme";
import { FormSheet } from "../../ui/FormSheet";
import { Button, Card, CodeInput, Field, Notice, Row, Segmented, Switch, Text } from "../../ui";

function show(value: Value | null): string {
  if (!value) return "Dihapus";
  if (value.kind === "todo") return value.title + " · " + value.status + " · urutan " + value.position;
  if (value.kind === "handoff")
    return [value.summary, ...value.done.map((x) => "Selesai · " + x), ...value.next.map((x) => "Lanjut · " + x), ...value.files.map((f) => "File · " + f), value.pinned ? "Disematkan" : ""]
      .filter(Boolean).join("\n");
  return value.text;
}

const linesOf = (s: string) => s.split("\n").filter(Boolean);

export function BrainConflicts({ items, resolve }: { items: Conflict[]; resolve: (item: Conflict, value: Value | null) => Promise<void> }) {
  const t = useTheme();
  const [selected, setSelected] = useState<Conflict>();
  const [draft, setDraft] = useState<Value | null>(null);
  const [choice, setChoice] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const choose = (revision: Revision) => {
    setChoice(revision.revision);
    setDraft(revision.value ? (JSON.parse(JSON.stringify(revision.value)) as Value) : null);
    setError("");
  };
  const patch = (next: Partial<Value>) => setDraft((d) => (d ? ({ ...d, ...next } as Value) : d));

  async function save() {
    if (!selected || !choice) return;
    setSaving(true);
    try {
      await resolve(selected, draft);
      setSelected(undefined);
    } catch (e) {
      setError(errorMessage(e, "Gagal menyimpan resolusi."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Card>
        {items.map((item, i) => (
          <Row key={item.item} style={{ paddingTop: i ? space(3) : 0, borderTopWidth: i ? 0.5 : 0, borderTopColor: t.line }}>
            <View style={{ flex: 1, gap: space(0.5) }}>
              <Text size="sm" weight="600">{labels[item.tips[0].kind]} · {item.tips.length} versi</Text>
              <Text size="xs" tone="muted" numberOfLines={1}>{show(item.tips[0].value)}</Text>
            </View>
            <Button title="Bandingkan" size="sm" onPress={() => { setSelected(item); setChoice(""); setDraft(null); setError(""); }} />
          </Row>
        ))}
      </Card>

      <FormSheet
        visible={!!selected}
        title={selected ? "Konflik · " + labels[selected.tips[0].kind] : ""}
        onClose={() => { if (!saving) setSelected(undefined); }}
        confirmLabel={choice && !draft ? "Hapus item" : "Simpan"}
        onConfirm={() => void save()}
        confirmDisabled={!choice}
        busy={saving}
      >
        {selected ? (
          <>
            <View style={{ gap: space(1) }}>
              <Text weight="600" size="sm">Versi dasar</Text>
              <Text size="sm" tone="muted" numberOfLines={8}>{selected.base ? show(selected.base.value) : "Belum ada versi bersama"}</Text>
            </View>
            <Text weight="600" size="sm">Pilih versi untuk dipakai atau disunting</Text>
            {selected.tips.map((tip) => {
              const on = choice === tip.revision;
              return (
                <Pressable key={tip.revision} onPress={() => choose(tip)} style={{ borderRadius: radius.md, borderWidth: on ? 2 : 1, borderColor: on ? t.accent : t.line, backgroundColor: on ? t.surfaceActive : "transparent", padding: space(3), gap: space(1) }}>
                  <Text weight="600" size="sm">{tip.author}</Text>
                  <Text size="xs" tone="subtle">{tip.origin.slice(0, 8)} · {new Date(tip.at).toLocaleString("id-ID")}</Text>
                  <Text size="sm" numberOfLines={12}>{show(tip.value)}</Text>
                </Pressable>
              );
            })}
            {choice && !draft ? <Notice text="Item akan dihapus di semua replika." /> : null}
            {draft?.kind === "todo" ? (
              <>
                <Field label="Judul" value={draft.title} maxLength={500} onChangeText={(title) => patch({ title })} />
                <Segmented value={draft.status} onChange={(status) => patch({ status })} options={[{ value: "pending", label: "Terbuka" }, { value: "in_progress", label: "Dikerjakan" }, { value: "completed", label: "Selesai" }]} />
                <Field label="Urutan" keyboardType="numeric" value={String(draft.position)} onChangeText={(v) => patch({ position: Number(v) || 0 })} />
              </>
            ) : null}
            {draft?.kind === "handoff" ? (
              <>
                <Text size="sm" tone="muted" weight="500">Ringkasan</Text>
                <CodeInput value={draft.summary} maxLength={8000} onChangeText={(summary) => patch({ summary })} style={{ minHeight: 80, fontFamily: undefined, fontSize: 14 }} />
                {(["done", "next", "files"] as const).map((key, i) => (
                  <View key={key} style={{ gap: space(1.5) }}>
                    <Text size="sm" tone="muted" weight="500">{["Selesai", "Lanjut", "File"][i]} · satu per baris</Text>
                    <CodeInput value={draft[key].join("\n")} onChangeText={(v) => patch({ [key]: linesOf(v) })} style={{ minHeight: 60 }} />
                  </View>
                ))}
                <Row style={{ justifyContent: "space-between" }}><Text size="sm">Sematkan</Text><Switch value={draft.pinned} onValueChange={(pinned) => patch({ pinned })} /></Row>
              </>
            ) : null}
            {draft && (draft.kind === "summary" || draft.kind === "knowledge" || draft.kind === "decision") ? (
              <>
                <Text size="sm" tone="muted" weight="500">Hasil akhir</Text>
                <CodeInput value={draft.text} maxLength={draft.kind === "summary" ? 40000 : 8000} onChangeText={(text) => patch({ text })} style={{ minHeight: 120, fontFamily: undefined, fontSize: 14 }} />
              </>
            ) : null}
            {error ? <Notice text={error} /> : null}
          </>
        ) : null}
      </FormSheet>
    </>
  );
}
