import * as DocumentPicker from "expo-document-picker";
import { router } from "expo-router";
import { useState } from "react";
import { RefreshControl, View } from "react-native";
import { useResource } from "../../src/hooks/useResource";
import { readBase64 } from "../../src/lib/files";
import { attempt, lines } from "../../src/lib/format";
import { useSession } from "../../src/session/SessionProvider";
import { skillsApi } from "../../src/shared/api";
import { errorMessage } from "../../src/shared/http";
import type { DiscoveredSkill } from "../../src/shared/types";
import { space, useTheme } from "../../src/theme";
import { Badge, Button, Card, CodeInput, EmptyState, Field, ListRow, Notice, Row, Screen, Segmented, Text, SkeletonList, Switch } from "../../src/ui";

type Mode = "list" | "discover" | "upload" | "create";

const sourceLabel = (source: string) => (source.startsWith("upload:") ? "Unggahan " + source.slice(7) : source.startsWith("import:") ? "Impor dari " + source.slice(7) : "Dibuat di Toolsmith");

export default function SkillsScreen() {
  const t = useTheme();
  const { instanceId } = useSession();
  const { data, error, loading, refreshing, refresh, reload } = useResource(() => skillsApi.list(), [instanceId]);
  const [mode, setMode] = useState<Mode>("list");
  const [overwrite, setOverwrite] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // discover
  const [roots, setRoots] = useState("");
  const [found, setFound] = useState<DiscoveredSkill[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  // create
  const [form, setForm] = useState({ name: "", description: "", body: "" });

  const wrap = async (action: () => Promise<string>) => {
    setBusy(true); setNotice(null);
    try { setNotice(await action()); await reload(); } catch (e) { setNotice(errorMessage(e, "Gagal")); } finally { setBusy(false); }
  };

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.fgSubtle} />}>
      <Segmented<Mode> value={mode} onChange={(m) => { setMode(m); setNotice(null); }} options={[
        { value: "list", label: "Skill" }, { value: "discover", label: "Temukan" }, { value: "upload", label: "Unggah" }, { value: "create", label: "Buat" },
      ]} />
      {error ? <Notice text={error} /> : null}
      {loading && !data ? <SkeletonList /> : null}
      {notice ? <Notice tone="info" text={notice} /> : null}

      {mode === "list" ? (
        <>
          {data?.root ? <Text size="xs" tone="faint" selectable>Folder skill: {data.root}</Text> : null}
          {data && data.skills.length === 0 ? <EmptyState title="Belum ada skill" body="Temukan skill yang sudah ada di komputer, unggah .zip/.skill, atau buat baru." /> : null}
          {data?.skills.length ? (
            <Card>
              {data.skills.map((s, i) => (
                <ListRow
                  key={s.name}
                  first={i === 0}
                  title={s.name}
                  subtitle={`${s.description} · ${sourceLabel(s.source)}`}
                  onPress={() => router.push({ pathname: "/skills/[name]", params: { name: s.name } })}
                  trailing={
                    <View style={{ flexDirection: "row", alignItems: "center", gap: space(2) }}>
                      {s.hasScripts ? <Badge label="script" tone="warning" /> : null}
                      <Switch value={s.enabledByDefault} onValueChange={(v) => void attempt(async () => { await skillsApi.update(s.name, { enabledByDefault: v }); await reload(); })} />
                    </View>
                  }
                />
              ))}
            </Card>
          ) : null}
          <Text size="xs" tone="faint">Saklar = aktif secara default untuk semua proyek. Bisa diatur per proyek di halaman Proyek.</Text>
        </>
      ) : null}

      {mode === "discover" ? (
        <>
          <Card>
            <Text size="sm" tone="subtle">Cari folder skill (berisi SKILL.md) di lokasi bawaan agent. Tambahkan folder lain jika perlu.</Text>
            <CodeInput value={roots} onChangeText={setRoots} placeholder="Folder tambahan (satu per baris, opsional)" style={{ minHeight: 60 }} />
            <Button title="Cari" loading={busy} onPress={() => void attempt(async () => { setBusy(true); try { setFound(await skillsApi.discover(lines(roots))); setPicked(new Set()); } finally { setBusy(false); } })} />
          </Card>
          {found ? (
            <Card>
              {found.length === 0 ? <Text tone="subtle">Tidak ditemukan.</Text> : null}
              {found.map((s, i) => (
                <ListRow
                  key={s.path}
                  first={i === 0}
                  title={s.name}
                  subtitle={s.error ?? `${s.description} · ${s.origin} · ${s.path}`}
                  trailing={s.imported && !overwrite ? <Badge label="sudah diimpor" /> : (
                    <Switch value={picked.has(s.path)} disabled={!!s.error} onValueChange={(v) => setPicked((p) => { const n = new Set(p); if (v) n.add(s.path); else n.delete(s.path); return n; })} />
                  )}
                />
              ))}
            </Card>
          ) : null}
          <Row style={{ justifyContent: "space-between" }}><Text>Timpa skill yang sudah ada</Text><Switch value={overwrite} onValueChange={setOverwrite} /></Row>
          <Button title={`Impor${picked.size ? " " + picked.size : ""}`} variant="primary" loading={busy} disabled={!picked.size} onPress={() => void wrap(async () => {
            const results = await skillsApi.importFolders([...picked], overwrite);
            setPicked(new Set());
            return results.map((r) => `${r.ok ? "✓" : "✗"} ${r.skill ?? r.path}${r.error ? ": " + r.error : ""}`).join("\n");
          })} />
        </>
      ) : null}

      {mode === "upload" ? (
        <Card>
          <Text size="sm" tone="subtle">Pilih file .zip atau .skill (maks 20 MB) dari HP.</Text>
          <Row style={{ justifyContent: "space-between" }}><Text>Timpa skill yang sudah ada</Text><Switch value={overwrite} onValueChange={setOverwrite} /></Row>
          <Button title="Pilih file & unggah" variant="primary" loading={busy} onPress={() => void wrap(async () => {
            const pick = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, type: ["application/zip", "application/octet-stream", "*/*"] });
            if (pick.canceled) return "Dibatalkan.";
            const file = pick.assets[0];
            if (!/\.(zip|skill)$/i.test(file.name)) throw new Error("Pilih file .zip atau .skill.");
            if ((file.size ?? 0) > 20 * 1024 * 1024) throw new Error("File terlalu besar (maks 20 MB).");
            const skill = await skillsApi.upload(file.name, await readBase64(file.uri), overwrite);
            return `Skill ${skill.name} diunggah.`;
          })} />
        </Card>
      ) : null}

      {mode === "create" ? (
        <Card>
          <Field label="Nama" value={form.name} onChangeText={(v) => setForm((f) => ({ ...f, name: v }))} placeholder="review-pr" />
          <Field label="Deskripsi" value={form.description} onChangeText={(v) => setForm((f) => ({ ...f, description: v }))} autoCapitalize="sentences" placeholder="Kapan skill ini dipakai" />
          <Text size="sm" tone="muted" weight="500">Instruksi</Text>
          <CodeInput value={form.body} onChangeText={(v) => setForm((f) => ({ ...f, body: v }))} placeholder="Langkah-langkah untuk agent…" style={{ minHeight: 200 }} />
          <Button title="Buat skill" variant="primary" loading={busy} disabled={!form.name.trim() || !form.description.trim()} onPress={() => void wrap(async () => {
            const skill = await skillsApi.create({ name: form.name.trim(), description: form.description.trim(), body: form.body });
            setForm({ name: "", description: "", body: "" });
            setMode("list");
            return `Skill ${skill.name} dibuat.`;
          })} />
        </Card>
      ) : null}
    </Screen>
  );
}
