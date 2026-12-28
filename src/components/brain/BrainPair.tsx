/** Make a project a Brain hub, or join one on another instance (console BrainPair). */
import { useState } from "react";
import { View } from "react-native";
import { brainApi, kinds, labels, listProjects, type BrainApi, type Kind, type Pairing, type Preview } from "../../shared/brain";
import { errorMessage } from "../../shared/http";
import type { Project } from "../../shared/types";
import type { Instance } from "../../session/SessionProvider";
import { space, useTheme } from "../../theme";
import { FormSheet } from "../../ui/FormSheet";
import { Picker } from "../../ui/Picker";
import { Button, Notice, Row, Switch, Text } from "../../ui";

export function BrainPair({ api, instance, instances, project, joining, close, paired }: {
  api: BrainApi;
  instance: Instance;
  instances: Instance[];
  project: Project;
  joining: boolean;
  close: () => void;
  paired: () => void;
}) {
  const t = useTheme();
  const [categories, setCategories] = useState<Kind[]>([]);
  const [hubId, setHubId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [choices, setChoices] = useState<Project[]>([]);
  const [preview, setPreview] = useState<Preview>();
  const [pairing, setPairing] = useState<Pairing>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const others = instances.filter((i) => i.id !== instance.id);
  const hub = instances.find((i) => i.id === hubId);
  const source = choices.find((p) => p.id === projectId);

  async function selectHub(id: string) {
    setHubId(id);
    setProjectId("");
    setChoices([]);
    setError("");
    if (!id) return;
    setBusy(true);
    try {
      const list = (await listProjects(id)).projects;
      setChoices(list);
      if (!list.length) setError("Belum ada proyek di instance ini.");
    } catch (e) {
      setError(errorMessage(e, "Gagal memuat proyek hub."));
    } finally {
      setBusy(false);
    }
  }

  async function inspect() {
    setBusy(true);
    setError("");
    try {
      let next: Pairing;
      if (joining) {
        const remote = brainApi(hubId, projectId);
        const status = await remote.status();
        if (status.mode !== "hub" || status.protocol !== 1 || !status.categories) throw new Error("Pilih proyek yang sudah menjadi hub Brain v1.");
        setCategories(status.categories);
        const { brain, invitation } = await remote.invite();
        next = { hubId, brain, invitation, categories: status.categories };
      } else next = { categories };
      setPairing(next);
      setPreview(await api.preview(next));
    } catch (e) {
      setError(errorMessage(e, "Gagal meninjau proyek."));
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!pairing) return;
    setBusy(true);
    setError("");
    try {
      await api.pair(pairing);
      paired();
    } catch (e) {
      setError(errorMessage(e, "Gagal menghubungkan proyek.") + " Tinjau ulang sebelum mencoba lagi.");
      setPreview(undefined);
    } finally {
      setBusy(false);
    }
  }

  const blocked = !!preview?.local.blocked?.length;
  const toggle = (kind: Kind, on: boolean) => setCategories((c) => (on ? [...c, kind] : c.filter((k) => k !== kind)));

  return (
    <FormSheet
      visible
      title={joining ? "Hubungkan ke hub" : "Jadikan hub"}
      onClose={() => { if (!busy) (preview ? setPreview(undefined) : close()); }}
      confirmLabel={preview ? (joining ? "Hubungkan" : "Aktifkan") : busy ? "Memuat…" : "Tinjau"}
      onConfirm={() => void (preview ? confirm() : inspect())}
      confirmDisabled={preview ? blocked : joining ? !projectId : !categories.length}
      busy={busy}
    >
      <View style={{ gap: space(0.5) }}>
        <Text weight="600">{instance.name} · {project.name}</Text>
        <Text size="xs" tone="subtle" style={{ fontFamily: "monospace" }}>{project.root}</Text>
      </View>

      {preview ? (
        <>
          {hub && source ? (
            <View style={{ gap: space(0.5) }}>
              <Text weight="600">Hub · {hub.name} · {source.name}</Text>
              <Text size="xs" tone="subtle" style={{ fontFamily: "monospace" }}>{source.root}</Text>
            </View>
          ) : null}
          <View>
            <Row style={{ paddingBottom: space(2) }}>
              <Text size="sm" tone="subtle" style={{ flex: 1 }}>Kategori</Text>
              <Text size="sm" tone="subtle" style={{ width: 56, textAlign: "right" }}>Lokal</Text>
              {preview.hub ? <Text size="sm" tone="subtle" style={{ width: 56, textAlign: "right" }}>Hub</Text> : null}
            </Row>
            {categories.map((kind) => (
              <Row key={kind} style={{ paddingVertical: space(2), borderTopWidth: 0.5, borderTopColor: t.line }}>
                <Text size="sm" style={{ flex: 1 }}>{labels[kind]}</Text>
                <Text size="sm" style={{ width: 56, textAlign: "right" }}>{String(preview.local.counts[kind] ?? 0)}</Text>
                {preview.hub ? <Text size="sm" style={{ width: 56, textAlign: "right" }}>{String(preview.hub.counts[kind] ?? 0)}</Text> : null}
              </Row>
            ))}
          </View>
          {categories.includes("summary") ? [preview.local, preview.hub].map((snapshot, index) => snapshot ? (
            <View key={index} style={{ gap: space(1) }}>
              <Text weight="600" size="sm">Ringkasan {index ? "hub" : "lokal"}</Text>
              <Text size="sm" tone="muted" numberOfLines={8}>{snapshot.summary || "Kosong"}</Text>
            </View>
          ) : null) : null}
          {blocked ? (
            <View style={{ gap: space(1) }}>
              <Notice text="Periksa data sensitif atau referensi di luar proyek sebelum melanjutkan." />
              {preview.local.blocked!.map((item) => <Text key={item} size="xs" tone="danger" style={{ fontFamily: "monospace" }}>{item}</Text>)}
            </View>
          ) : (
            <Text size="sm" tone="muted">
              {joining ? "Perubahan pada kategori ini akan disinkronkan dua arah. Versi yang berbeda bisa ditinjau di Konflik." : "Proyek yang terhubung nanti akan berbagi kategori di atas."}
            </Text>
          )}
          <Button title="Kembali" variant="ghost" disabled={busy} onPress={() => setPreview(undefined)} />
        </>
      ) : joining ? (
        <>
          <Picker label="Instance hub" value={hubId} onChange={(v) => void selectHub(v)} options={[{ value: "", label: "Pilih instance" }, ...others.map((i) => ({ value: i.id, label: i.name }))]} />
          <Picker label="Proyek hub" value={projectId} onChange={setProjectId} options={[{ value: "", label: choices.length ? "Pilih proyek" : "—" }, ...choices.map((p) => ({ value: p.id, label: p.name + " · " + p.root }))]} />
          <Text size="xs" tone="subtle">Tinjau untuk meminta undangan sekali pakai yang berlaku 10 menit.</Text>
        </>
      ) : (
        <View style={{ gap: space(1) }}>
          <Text weight="600" size="sm">Kategori yang dibagikan</Text>
          {kinds.map((kind) => (
            <Row key={kind} style={{ justifyContent: "space-between", paddingVertical: space(1.5) }}>
              <Text>{labels[kind]}</Text>
              <Switch value={categories.includes(kind)} disabled={busy} onValueChange={(v) => toggle(kind, v)} />
            </Row>
          ))}
        </View>
      )}
      {error ? <Notice text={error} /> : null}
    </FormSheet>
  );
}
