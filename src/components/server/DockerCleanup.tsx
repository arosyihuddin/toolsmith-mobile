/** Docker cleanup sheet (console features/server/DockerCleanup.svelte). */
import { useEffect, useState } from "react";
import { Alert, View } from "react-native";
import { formatBytes } from "../../lib/server";
import { errorMessage } from "../../shared/http";
import { serverApi, type DockerPrunePreview } from "../../shared/server";
import { space, useTheme } from "../../theme";
import { FormSheet } from "../../ui/FormSheet";
import { Notice, Row, Skeleton, Text } from "../../ui";

export function DockerCleanup({ visible, onClose, onDone }: { visible: boolean; onClose: () => void; onDone: () => void }) {
  const t = useTheme();
  const [preview, setPreview] = useState<DockerPrunePreview | null>(null);
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);
  const nothing = !!preview && preview.danglingImages === 0 && preview.buildCacheEntries === 0;

  useEffect(() => {
    if (!visible) return;
    setPreview(null); setError("");
    serverApi.dockerPrunePreview().then(setPreview).catch((e) => setError(errorMessage(e, "Pemakaian disk Docker tidak bisa dibaca")));
  }, [visible]);

  async function prune() {
    setRunning(true);
    try {
      const { record } = await serverApi.dockerPrune();
      Alert.alert(record.ok ? "Docker dibersihkan" : "Pembersihan Docker gagal", record.message);
      onDone();
      onClose();
    } catch (e) {
      setError(errorMessage(e, "Pembersihan Docker ditolak"));
    } finally {
      setRunning(false);
    }
  }

  const row = (label: string, value: string) => (
    <Row style={{ justifyContent: "space-between", paddingVertical: space(2.5), borderTopWidth: 0.5, borderTopColor: t.line }}>
      <Text size="sm" tone="muted">{label}</Text>
      <Text size="sm">{value}</Text>
    </Row>
  );

  return (
    <FormSheet visible={visible} title="Bersihkan Docker" onClose={() => { if (!running) onClose(); }} confirmLabel={running ? "Membersihkan…" : "Bersihkan"}
      onConfirm={() => void prune()} confirmDisabled={!preview || nothing} busy={running}>
      <Text size="sm" tone="muted">Hanya yang tidak dipakai: image tanpa tag dan tanpa container, serta cache build.</Text>
      {error ? <Notice text={error} /> : null}
      {!error && !preview ? <View style={{ gap: space(2) }}><Skeleton height={14} /><Skeleton height={14} width="80%" /></View> : null}
      {preview ? (
        <View>
          {row(`Image tanpa tag (${preview.danglingImages})`, formatBytes(preview.danglingImageBytes))}
          {row(`Cache build (${preview.buildCacheEntries})`, formatBytes(preview.buildCacheBytes))}
          <Text size="xs" tone="subtle" style={{ marginTop: space(3) }}>
            {nothing ? "Tidak ada yang perlu dibersihkan." : "Container, volume dan image yang bertag tidak disentuh. Build berikutnya akan lebih lama karena cache-nya dibuat ulang."}
          </Text>
        </View>
      ) : null}
    </FormSheet>
  );
}
