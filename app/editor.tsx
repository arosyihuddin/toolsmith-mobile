import { File, Paths } from "expo-file-system";
import { Stack, useLocalSearchParams } from "expo-router";
import * as Sharing from "expo-sharing";
import { Save, Share2, Undo2 } from "lucide-react-native";
import { HeaderActions } from "../src/ui/HeaderActions";
import { useEffect, useMemo, useState } from "react";
import { Image, ScrollView, View } from "react-native";
import { RNText } from "../src/i18n/text";
import { useResource } from "../src/hooks/useResource";
import { attempt } from "../src/lib/format";
import { authHeaders } from "../src/shared/connection";
import { workspaceApi } from "../src/shared/api";
import { basename, displayPath, previewKindFor } from "../src/shared/workspace-path";
import { radius, space, useTheme, fonts } from "../src/theme";
import { Button, Card, CodeInput, Loading, Notice, Row, Screen, Segmented, Text } from "../src/ui";

const EDIT_LIMIT = 300_000; // characters; larger files open read-only

type DiffLine = { kind: " " | "+" | "-"; text: string };

/** Line diff via LCS; falls back to before/after blocks for very large files. */
function diffLines(before: string, after: string): DiffLine[] | null {
  const a = before.split("\n"), b = after.split("\n");
  if (a.length * b.length > 4_000_000) return null;
  const n = a.length, m = b.length;
  const dp: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out: DiffLine[] = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { out.push({ kind: " ", text: a[i] }); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) out.push({ kind: "-", text: a[i++] });
    else out.push({ kind: "+", text: b[j++] });
  }
  while (i < n) out.push({ kind: "-", text: a[i++] });
  while (j < m) out.push({ kind: "+", text: b[j++] });
  return out;
}

function DiffView({ path }: { path: string }) {
  const t = useTheme();
  const { data, error } = useResource(() => workspaceApi.gitDiff(path), [path]);
  const lines = useMemo(() => (data ? diffLines(data.before, data.after) : null), [data]);
  const [onlyChanges, setOnlyChanges] = useState<"changes" | "all">("changes");
  if (error) return <Notice text={error} />;
  if (!data) return <Loading />;
  if (!lines) return <Notice tone="warning" text="File terlalu besar untuk ditampilkan sebagai diff." />;
  const shown = onlyChanges === "changes" ? lines.filter((l, i) => l.kind !== " " || lines.slice(Math.max(0, i - 3), i + 4).some((x) => x.kind !== " ")) : lines;
  return (
    <>
      <Segmented value={onlyChanges} onChange={setOnlyChanges} options={[{ value: "changes", label: "Perubahan" }, { value: "all", label: "Seluruh file" }]} />
      <ScrollView horizontal style={{ borderRadius: radius.md, backgroundColor: t.surfaceHover }}>
        <View style={{ padding: space(2) }}>
          {shown.map((l, i) => (
            <RNText key={i} selectable style={{ fontFamily: fonts.mono, fontSize: 12, color: l.kind === "+" ? t.success : l.kind === "-" ? t.danger : t.fgMuted, backgroundColor: l.kind === "+" ? t.successTint : l.kind === "-" ? t.dangerTint : "transparent" }}>
              {l.kind} {l.text}
            </RNText>
          ))}
        </View>
      </ScrollView>
    </>
  );
}

function PreviewView({ path }: { path: string }) {
  const kind = previewKindFor(path);
  const [busy, setBusy] = useState(false);
  const download = () => void attempt(async () => {
    setBusy(true);
    try {
      const target = new File(Paths.cache, basename(path));
      if (target.exists) target.delete();
      const file = await File.downloadFileAsync(workspaceApi.downloadUrl(path), target, { headers: authHeaders() });
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri);
    } finally { setBusy(false); }
  });
  return (
    <>
      {kind === "image" && !path.toLowerCase().endsWith(".svg") ? (
        <Image source={{ uri: workspaceApi.previewUrl(path), headers: authHeaders() }} style={{ width: "100%", aspectRatio: 1, borderRadius: radius.md }} resizeMode="contain" />
      ) : (
        <Notice tone="info" text={`Pratinjau ${kind ?? "file"} tidak ditampilkan di app. Unduh untuk membuka dengan aplikasi lain.`} />
      )}
      <Stack.Screen options={{ headerRight: () => <HeaderActions actions={[{ icon: Share2, label: "Unduh & bagikan", busy, onPress: download }]} /> }} />
    </>
  );
}

function TextEditor({ path }: { path: string }) {
  const { data, error } = useResource(() => workspaceApi.readFile(path), [path]);
  const [content, setContent] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (data !== null) { setContent(data); setSaved(data); } }, [data]);
  if (error) return <Notice text={error} />;
  if (content === null) return <Loading />;
  const tooLarge = (saved ?? "").length > EDIT_LIMIT;
  const dirty = content !== saved;
  return (
    <>
      <Stack.Screen options={{ headerRight: () => <HeaderActions actions={[
        { icon: Undo2, label: "Kembalikan", disabled: !dirty, onPress: () => setContent(saved) },
        { icon: Save, label: "Simpan file", disabled: !dirty || tooLarge, busy, onPress: () => void attempt(async () => { setBusy(true); try { await workspaceApi.writeFile(path, content); setSaved(content); } finally { setBusy(false); } }) },
      ]} /> }} />
      {tooLarge ? <Notice tone="warning" text="File besar, dibuka hanya-baca." /> : null}
      <CodeInput value={content} onChangeText={setContent} editable={!tooLarge} style={{ minHeight: 420 }} />
    </>
  );
}

export default function EditorScreen() {
  const { path, diff } = useLocalSearchParams<{ path: string; diff?: string }>();
  const [mode, setMode] = useState<"edit" | "diff">(diff ? "diff" : "edit");
  const preview = previewKindFor(path) !== null;
  return (
    <Screen>
      <Stack.Screen options={{ title: basename(path) }} />
      <Card>
        <Text size="xs" tone="faint" selectable>{displayPath(path)}</Text>
      </Card>
      {!preview ? <Segmented value={mode} onChange={setMode} options={[{ value: "edit", label: "Isi" }, { value: "diff", label: "Diff git" }]} /> : null}
      {preview ? <PreviewView path={path} /> : mode === "diff" ? <DiffView path={path} /> : <TextEditor path={path} />}
    </Screen>
  );
}
