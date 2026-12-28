/**
 * One step to share a project's Brain with another instance saved in the app
 * (console BrainConnect). This project becomes the hub unless only the other
 * one already is; the app makes it a hub if needed, asks it for an invitation
 * and has the other side join with it.
 */
import { useEffect, useState } from "react";
import { View } from "react-native";
import { brainApi, kinds, labels, listProjects, type Kind, type Preview, type Status } from "../../shared/brain";
import { postJson } from "../../shared/brain-http";
import { errorMessage } from "../../shared/http";
import type { Project } from "../../shared/types";
import type { Instance } from "../../session/SessionProvider";
import { space } from "../../theme";
import { FormSheet } from "../../ui/FormSheet";
import { Picker } from "../../ui/Picker";
import { Field, Notice, Row, Switch, Text } from "../../ui";

const NEW = "__new__";
const projectsPath = (instance: string) => "/control/v1/instances/" + encodeURIComponent(instance) + "/runtime/api/projects";

export function BrainConnect({ instance, instances, project, status, close, connected }: {
  instance: Instance;
  instances: Instance[];
  project: Project;
  status: Status;
  close: () => void;
  connected: () => void;
}) {
  const others = instances.filter((i) => i.id !== instance.id);
  const [targetId, setTargetId] = useState(others.length === 1 ? others[0]!.id : "");
  const [choices, setChoices] = useState<Project[]>([]);
  const [targetProjectId, setTargetProjectId] = useState("");
  const [newRoot, setNewRoot] = useState("");
  const [targetStatus, setTargetStatus] = useState<Status | null>(null);
  const [categories, setCategories] = useState<Kind[]>(status.mode === "hub" && status.categories ? [...status.categories] : [...kinds]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [step, setStep] = useState<"choose" | "review">("choose");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");

  const target = instances.find((i) => i.id === targetId);
  const targetProject = choices.find((p) => p.id === targetProjectId);
  const hubIsHere = status.mode === "hub" || targetStatus?.mode !== "hub";
  const categoriesFixed = status.mode === "hub" || targetStatus?.mode === "hub";

  async function loadStatus(instanceId: string, projectId: string) {
    setTargetStatus(null);
    if (!projectId || projectId === NEW) return;
    try {
      const next = await brainApi(instanceId, projectId).status();
      setTargetStatus(next);
      if (next.mode === "hub" && status.mode !== "hub" && next.categories) setCategories([...next.categories]);
    } catch (e) { setError(errorMessage(e, "Status Brain proyek tujuan tidak bisa dibaca.")); }
  }

  useEffect(() => {
    setChoices([]); setTargetProjectId(""); setTargetStatus(null); setError("");
    if (!targetId) return;
    let active = true;
    setBusy(true);
    listProjects(targetId)
      .then(({ projects }) => {
        if (!active) return;
        setChoices(projects);
        // Same folder name on the other side is the likely match.
        const match = projects.find((p) => p.name === project.name);
        setTargetProjectId(match?.id ?? (projects.length ? "" : NEW));
        if (match) void loadStatus(targetId, match.id);
      })
      .catch((e) => active && setError(errorMessage(e, "Proyek di instance itu tidak bisa dimuat.")))
      .finally(() => active && setBusy(false));
    return () => { active = false; };
  }, [targetId]);

  function problem(): string {
    if (!target) return "Pilih instance tujuan.";
    if (targetProjectId === NEW && !newRoot.trim().startsWith("/")) return "Isi folder proyek di instance tujuan, berupa path absolut.";
    if (!targetProjectId) return "Pilih proyek tujuan.";
    if (targetStatus?.mode === "replica") return "Proyek tujuan sudah terhubung ke hub lain. Putuskan dulu tautannya di sana.";
    if (status.mode === "hub" && targetStatus?.mode === "hub") return "Kedua proyek sudah menjadi hub. Pilih proyek lain sebagai tujuan.";
    if (!categories.length) return "Pilih minimal satu kategori.";
    return "";
  }

  async function review() {
    const message = problem();
    setError(message);
    if (message) return;
    setBusy(true);
    try {
      setPreview(hubIsHere && status.mode !== "hub" ? await brainApi(instance.id, project.id).preview({ categories }) : null);
      setStep("review");
    } catch (e) { setError(errorMessage(e, "Proyek tidak bisa ditinjau.")); }
    finally { setBusy(false); }
  }

  async function connect() {
    setBusy(true); setError("");
    try {
      let remoteId = targetProjectId;
      if (targetProjectId === NEW) {
        setProgress(`Membuat proyek di ${target!.name}…`);
        remoteId = (await postJson<{ project: Project }>(projectsPath(targetId), { root: newRoot.trim() })).project.id;
        setTargetProjectId(remoteId);
      }
      const [hubInstance, hubProject, joinInstance, joinProject] = hubIsHere
        ? [instance, project.id, target!, remoteId]
        : [target!, remoteId, instance, project.id];
      const hubApi = brainApi(hubInstance.id, hubProject);
      if ((hubIsHere ? status.mode : targetStatus?.mode) !== "hub") {
        setProgress(`Menjadikan ${hubInstance.name} hub…`);
        await hubApi.pair({ categories });
      }
      setProgress("Menghubungkan…");
      const { brain, invitation } = await hubApi.invite();
      // The app has no control plane to fill in the hub's address: send it here.
      await postJson(projectsPath(joinInstance.id) + "/" + encodeURIComponent(joinProject) + "/brain/join", {
        endpoint: hubInstance.baseUrl.replace(/\/$/, ""), brain, invitation, categories, confirm: true,
      });
      connected();
    } catch (e) {
      setError(errorMessage(e, "Gagal menghubungkan proyek."));
      setStep("choose");
    } finally { setBusy(false); setProgress(""); }
  }

  const toggle = (kind: Kind, on: boolean) => setCategories((c) => (on ? [...c, kind] : c.filter((k) => k !== kind)));
  const blocked = !!preview?.local.blocked?.length;
  const joiner = hubIsHere ? `${target?.name ?? ""}, ${targetProjectId === NEW ? newRoot : targetProject?.name ?? ""}` : `${instance.name}, ${project.name}`;
  const hubLabel = hubIsHere ? `${instance.name}, ${project.name}` : `${target?.name ?? ""}, ${targetProject?.name ?? ""}`;

  return (
    <FormSheet
      visible
      title="Hubungkan ke instance lain"
      onClose={() => { if (!busy) (step === "review" ? setStep("choose") : close()); }}
      confirmLabel={step === "review" ? (busy ? "Menghubungkan…" : "Hubungkan") : busy ? "Memuat…" : "Lanjut"}
      onConfirm={() => void (step === "review" ? connect() : review())}
      confirmDisabled={step === "review" ? blocked : !targetId || !targetProjectId}
      busy={busy}
    >
      {step === "choose" ? (
        <>
          <Text size="sm" tone="muted">Memori proyek {project.name} akan dibagikan dua arah dengan proyek di instance lain.</Text>
          <Picker label="Instance tujuan" value={targetId} onChange={setTargetId} options={[{ value: "", label: "Pilih instance" }, ...others.map((i) => ({ value: i.id, label: i.name }))]} />
          {targetId ? (
            <Picker
              label={`Proyek di ${target?.name ?? ""}`}
              value={targetProjectId}
              onChange={(value) => { setTargetProjectId(value); void loadStatus(targetId, value); }}
              options={[{ value: "", label: "Pilih proyek" }, ...choices.map((p) => ({ value: p.id, label: p.name + ", " + p.root })), { value: NEW, label: "Buat proyek baru…" }]}
            />
          ) : null}
          {targetProjectId === NEW ? (
            <Field label={`Folder proyek di ${target?.name ?? ""}`} value={newRoot} onChangeText={setNewRoot} placeholder="/home/user/project" autoCapitalize="none" autoCorrect={false} />
          ) : null}
          <View style={{ gap: space(1) }}>
            <Text weight="600" size="sm">Yang dibagikan</Text>
            {categoriesFixed ? <Text size="xs" tone="subtle">Mengikuti pengaturan hub yang sudah ada.</Text> : null}
            {kinds.map((kind) => (
              <Row key={kind} style={{ justifyContent: "space-between", paddingVertical: space(1.5) }}>
                <Text>{labels[kind]}</Text>
                <Switch value={categories.includes(kind)} disabled={busy || categoriesFixed} onValueChange={(v) => toggle(kind, v)} />
              </Row>
            ))}
          </View>
        </>
      ) : (
        <>
          <View style={{ gap: space(1.5) }}>
            <Text size="sm"><Text size="sm" tone="subtle">Hub  </Text>{hubLabel}</Text>
            <Text size="sm"><Text size="sm" tone="subtle">Bergabung  </Text>{joiner}</Text>
            <Text size="sm"><Text size="sm" tone="subtle">Dibagikan  </Text>{categories.map((k) => labels[k]).join(", ")}</Text>
          </View>
          {blocked ? (
            <View style={{ gap: space(1) }}>
              <Notice text="Periksa data sensitif atau referensi di luar proyek sebelum melanjutkan." />
              {preview!.local.blocked!.map((item) => <Text key={item} size="xs" tone="danger" style={{ fontFamily: "monospace" }}>{item}</Text>)}
            </View>
          ) : null}
          <Text size="xs" tone="subtle">Perubahan disinkronkan dua arah begitu terjadi. Kalau kedua sisi mengubah hal yang sama, bedanya muncul di Konflik. Instance tujuan harus bisa menjangkau alamat hub.</Text>
        </>
      )}
      {progress ? <Text size="sm" tone="muted">{progress}</Text> : null}
      {error ? <Notice text={error} /> : null}
    </FormSheet>
  );
}
