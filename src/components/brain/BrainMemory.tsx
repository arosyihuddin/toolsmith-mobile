/** Project memory (decisions and knowledge), as in the console's BrainMemory. */
import { History, Plus } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { timeAgo } from "../../lib/format";
import { labels, type BrainApi, type Memory, type Revision } from "../../shared/brain";
import { errorMessage } from "../../shared/http";
import { space, useTheme } from "../../theme";
import { FormSheet } from "../../ui/FormSheet";
import { Picker } from "../../ui/Picker";
import { Button, Card, CodeInput, Notice, Row, SearchField, Segmented, SkeletonList, Text } from "../../ui";

type Editor = "new" | "edit" | "history";

export function BrainMemory({ api, version, changed }: { api: BrainApi; version: number; changed: () => void }) {
  const t = useTheme();
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<Memory[]>();
  const [failure, setFailure] = useState("");
  const [editor, setEditor] = useState<Editor>();
  const [current, setCurrent] = useState<Memory>();
  const [kind, setKind] = useState<Memory["kind"]>("decision");
  const [text, setText] = useState("");
  const [history, setHistory] = useState<Revision[]>([]);
  const [archives, setArchives] = useState<{ brain: string; total: number }[]>([]);
  const [source, setSource] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const sequence = useRef(0);

  useEffect(() => {
    const term = query.trim();
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const result = await api.memories(term);
        if (active) { setItems(result); setFailure(""); }
      } catch (e) {
        if (active) setFailure(errorMessage(e, "Gagal memuat memori."));
      }
    }, term ? 250 : 0);
    return () => { active = false; clearTimeout(timer); };
  }, [api, query, version]);

  async function loadHistory(item: Memory, archive?: string) {
    const id = ++sequence.current;
    setHistory([]);
    setError("");
    try {
      const data = await api.history(item.kind, item.id, archive);
      if (id === sequence.current) setHistory(data.events.reverse());
    } catch (e) {
      if (id === sequence.current) setError(errorMessage(e, "Gagal memuat riwayat."));
    }
  }

  async function open(item?: Memory, mode: Editor = "new") {
    setCurrent(item);
    setKind(item?.kind ?? "decision");
    setText(item?.content ?? "");
    setError("");
    setEditor(mode);
    if (item && mode === "history") {
      setArchives([]);
      setSource("");
      void loadHistory(item);
      try { setArchives(await api.archives()); } catch (e) { setError(errorMessage(e, "Arsip tidak tersedia.")); }
    }
  }

  async function save(remove = false) {
    setSaving(true);
    setError("");
    try {
      await api.memory({ kind, text: remove ? null : text.trim(), id: current?.id, revision: current?.revision });
      setEditor(undefined);
      setQuery("");
      changed();
    } catch (e) {
      setError(errorMessage(e, "Memori gagal disimpan."));
    } finally {
      setSaving(false);
    }
  }

  const confirmDelete = () => Alert.alert("Hapus memori?", "Penghapusan akan diteruskan ke replika yang berbagi kategori ini.\n\n" + (current?.content ?? "").slice(0, 200), [
    { text: "Batal", style: "cancel" },
    { text: "Hapus memori", style: "destructive", onPress: () => void save(true) },
  ]);

  return (
    <>
      <Row style={{ justifyContent: "space-between" }}>
        <Text weight="600" size="md">Memori proyek</Text>
        <Button title="Tambah" size="sm" variant="primary" icon={<Plus size={15} color={t.accentFg} />} onPress={() => void open()} />
      </Row>
      <SearchField value={query} onChangeText={setQuery} placeholder="Cari keputusan dan pengetahuan" />
      {failure ? <Notice text={failure} /> : null}
      {!failure && !items ? <SkeletonList rows={4} /> : null}
      {items && !items.length ? (
        <Text tone="subtle" style={{ textAlign: "center", paddingVertical: space(4) }}>
          {query ? "Memori tidak ditemukan." : "Simpan keputusan atau pengetahuan agar agent bisa melanjutkan pekerjaan."}
        </Text>
      ) : null}
      {items?.length ? (
        <Card>
          {items.map((item, i) => (
            <Row key={item.id} style={{ alignItems: "flex-start", paddingTop: i ? space(3) : 0, borderTopWidth: i ? 0.5 : 0, borderTopColor: t.line }}>
              <Pressable style={{ flex: 1, gap: space(1) }} onPress={() => void open(item, "edit")}>
                <Text size="xs" tone="subtle">{labels[item.kind]} · {item.author} · {timeAgo(item.updated)}</Text>
                <Text size="sm" numberOfLines={3}>{item.content}</Text>
              </Pressable>
              <Pressable hitSlop={10} accessibilityLabel="Riwayat memori" onPress={() => void open(item, "history")}>
                <History size={17} color={t.fgSubtle} />
              </Pressable>
            </Row>
          ))}
        </Card>
      ) : null}
      {items?.length === 20 ? <Text size="xs" tone="faint">20 hasil terbaru. Persempit pencarian untuk melihat memori lainnya.</Text> : null}

      <FormSheet
        visible={editor === "new" || editor === "edit"}
        title={editor === "edit" ? "Sunting memori" : "Tambah memori"}
        onClose={() => { if (!saving) setEditor(undefined); }}
        confirmLabel="Simpan"
        onConfirm={() => void save()}
        confirmDisabled={!text.trim()}
        busy={saving}
      >
        <View style={{ gap: space(1.5) }}>
          <Text size="sm" tone="muted" weight="500">Kategori</Text>
          <Segmented<Memory["kind"]> value={kind} onChange={setKind} disabled={!!current} options={[{ value: "decision", label: "Keputusan" }, { value: "knowledge", label: "Pengetahuan" }]} />
        </View>
        <View style={{ gap: space(1.5) }}>
          <Text size="sm" tone="muted" weight="500">Isi memori</Text>
          <CodeInput value={text} onChangeText={setText} maxLength={8000} style={{ minHeight: 160, fontFamily: undefined, fontSize: 14 }} />
        </View>
        {error ? <Notice text={error} /> : null}
        {editor === "edit" ? <Button title="Hapus" variant="danger" disabled={saving} onPress={confirmDelete} /> : null}
      </FormSheet>

      <FormSheet visible={editor === "history"} title="Riwayat memori" onClose={() => setEditor(undefined)} confirmLabel="Tutup" onConfirm={() => setEditor(undefined)}>
        {archives.length ? (
          <Picker label="Sumber" value={source} onChange={(v) => { setSource(v); if (current) void loadHistory(current, v || undefined); }}
            options={[{ value: "", label: "Aktif" }, ...archives.map((a) => ({ value: a.brain, label: "Arsip · " + a.brain.slice(0, 8) }))]} />
        ) : null}
        {history.length === 0 ? <Text tone="subtle">Tidak ada revisi.</Text> : history.map((event) => (
          <View key={event.revision} style={{ gap: space(1), paddingBottom: space(3), borderBottomWidth: 0.5, borderBottomColor: t.line }}>
            <Text size="xs" tone="subtle">{event.author} · {new Date(event.at).toLocaleString("id-ID")}</Text>
            <Text size="sm" selectable>{event.value && "text" in event.value ? event.value.text : "Dihapus"}</Text>
          </View>
        ))}
        {error ? <Notice text={error} /> : null}
      </FormSheet>
    </>
  );
}
