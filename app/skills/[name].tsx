import { Trash2 } from "lucide-react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { HeaderActions } from "../../src/ui/HeaderActions";
import { useEffect, useState } from "react";
import { Alert } from "react-native";
import { useResource } from "../../src/hooks/useResource";
import { attempt, bytes } from "../../src/lib/format";
import { skillsApi } from "../../src/shared/api";
import type { SkillFileContent } from "../../src/shared/types";
import { Badge, Button, Card, CodeInput, ListRow, Loading, Mono, Notice, Row, Screen, Text, Switch } from "../../src/ui";

export default function SkillDetailScreen() {
  const { name } = useLocalSearchParams<{ name: string }>();
  const { data, error, setData } = useResource(() => skillsApi.get(name), [name]);
  const [content, setContent] = useState("");
  const [file, setFile] = useState<SkillFileContent | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (data) setContent(data.content); }, [data?.updatedAt]);
  if (!data && !error) return <Loading />;

  return (
    <Screen>
      <Stack.Screen options={{ title: name, headerRight: data ? () => <HeaderActions actions={[{ icon: Trash2, label: "Hapus skill", tone: "danger", onPress: () => Alert.alert("Hapus skill?", `${name} akan dihapus dari runtime.`, [
        { text: "Batal", style: "cancel" },
        { text: "Hapus", style: "destructive", onPress: () => void attempt(async () => { await skillsApi.remove(name); router.back(); }) },
      ]) }]} /> : undefined }} />
      {error ? <Notice text={error} /> : null}
      {data ? (
        <>
          <Card>
            <Text size="sm" tone="muted">{data.description}</Text>
            <Text size="xs" tone="faint" selectable>{data.path}</Text>
            <Row style={{ justifyContent: "space-between" }}>
              <Text>Aktif secara default</Text>
              <Switch value={data.enabledByDefault} onValueChange={(v) => void attempt(async () => setData(await skillsApi.update(name, { enabledByDefault: v })))} />
            </Row>
          </Card>
          <Card>
            <Text weight="600">SKILL.md</Text>
            <CodeInput value={content} onChangeText={setContent} style={{ minHeight: 320 }} />
            <Button title="Simpan" variant="primary" loading={saving} disabled={content === data.content} onPress={() => void attempt(async () => { setSaving(true); try { setData(await skillsApi.update(name, { content })); } finally { setSaving(false); } })} />
          </Card>
          {data.files.length ? (
            <Card>
              <Text weight="600">File</Text>
              {data.files.map((f, i) => (
                <ListRow key={f.path} first={i === 0} title={f.path} subtitle={bytes(f.size)} trailing={f.script ? <Badge label="script" tone="warning" /> : undefined}
                  onPress={() => void attempt(async () => setFile(await skillsApi.file(name, f.path)))} />
              ))}
            </Card>
          ) : null}
          {file ? (
            <Card>
              <Text weight="600">{file.path}</Text>
              {file.binary ? <Text tone="subtle">File biner ({bytes(file.size)}), tidak ditampilkan.</Text> : <Mono text={(file.text ?? "") + (file.truncated ? "\n… (terpotong)" : "")} />}
            </Card>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}
