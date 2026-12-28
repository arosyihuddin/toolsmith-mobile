/** Disk space per filesystem, Docker usage and largest folders (console pages/ServerDisk.svelte). */
import { Stack } from "expo-router";
import { ArrowUp, FolderSearch, HardDrive, Trash2 } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { useWatch } from "../../src/hooks/useResource";
import { Pressable, RefreshControl, View } from "react-native";
import { Bar } from "../../src/components/HostPanels";
import { DockerCleanup } from "../../src/components/server/DockerCleanup";
import { formatBytes, serverError } from "../../src/lib/server";
import { useSession } from "../../src/session/SessionProvider";
import { serverApi, type DockerDisk, type Filesystem, type FolderUsageResult } from "../../src/shared/server";
import { fonts, space, useTheme } from "../../src/theme";
import { HeaderActions } from "../../src/ui/HeaderActions";
import { Button, Card, EmptyState, Field, Notice, Row, Screen, SkeletonList, Text } from "../../src/ui";

const percent = (fs: Filesystem) => (fs.totalBytes > 0 ? Math.round((fs.usedBytes / fs.totalBytes) * 100) : 0);
const parent = (path: string) => (path === "/" ? "/" : path.replace(/\/[^/]+\/?$/, "") || "/");
const baseName = (path: string) => path.split("/").filter(Boolean).pop() ?? path;

export default function DiskScreen() {
  const t = useTheme();
  const { instanceId } = useSession();
  const [filesystems, setFilesystems] = useState<Filesystem[] | null>(null);
  const [docker, setDocker] = useState<DockerDisk | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [cleanup, setCleanup] = useState(false);
  const [folderPath, setFolderPath] = useState("/home");
  const [folders, setFolders] = useState<FolderUsageResult | null>(null);
  const [measuring, setMeasuring] = useState(false);
  const [folderError, setFolderError] = useState("");

  const load = useCallback(async () => {
    try { const r = await serverApi.disk(); setFilesystems(r.filesystems); setDocker(r.docker); setError(""); }
    catch (e) { setError(serverError(e, "Pemakaian disk tidak bisa dimuat")); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);
  useEffect(() => { setFilesystems(null); setDocker(null); setFolders(null); setLoading(true); void load(); }, [instanceId, load]);
  useWatch("/api/server/disk", (raw) => { const r = raw as Awaited<ReturnType<typeof serverApi.disk>>; setFilesystems(r.filesystems); setDocker(r.docker); setError(""); setLoading(false); }, load, 30000);

  async function measure(path = folderPath) {
    const target = path.trim() || "/";
    setFolderPath(target); setMeasuring(true); setFolderError("");
    try { setFolders(await serverApi.largestFolders(target)); }
    catch (e) { setFolderError(serverError(e, "Folder tidak bisa diukur")); }
    finally { setMeasuring(false); }
  }

  const tone = (v: number) => (v >= 90 ? t.danger : v >= 80 ? t.warning : t.fgMuted);
  const largest = folders?.folders[0]?.bytes ?? 0;

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={t.fgSubtle} />}>
      <Stack.Screen options={{ headerRight: () => <HeaderActions actions={[{ icon: Trash2, label: "Bersihkan Docker", hidden: !docker, onPress: () => setCleanup(true) }]} /> }} />
      {error ? <Notice text={error} /> : null}

      <Text weight="600">Filesystem</Text>
      <Text size="xs" tone="subtle">Ruang disk per perangkat. Subvolume dan bind mount di perangkat yang sama digabung.</Text>
      {loading && !filesystems ? <SkeletonList rows={2} /> : null}
      {filesystems && !filesystems.length ? <EmptyState icon={<HardDrive size={28} color={t.fgFaint} />} title="Tidak ada filesystem" body="df tidak mengembalikan filesystem yang bisa dibaca." /> : null}
      {filesystems?.length ? (
        <Card style={{ gap: 0 }}>
          {filesystems.map((fs, i) => {
            const used = percent(fs);
            return (
              <View key={fs.device} style={{ paddingVertical: space(3), gap: space(1.5), borderTopWidth: i ? 0.5 : 0, borderTopColor: t.line }}>
                <Row style={{ alignItems: "baseline" }}>
                  <Text style={{ fontFamily: fonts.mono, fontSize: 13, flex: 1 }} numberOfLines={1}>{fs.mounts[0]}</Text>
                  <Text size="sm" weight="600" style={{ color: tone(used) }}>{used}%</Text>
                </Row>
                <Bar value={used} color={used >= 90 ? t.danger : used >= 80 ? t.warning : t.accent} />
                <Text size="xs" tone="subtle">{formatBytes(fs.usedBytes)} dari {formatBytes(fs.totalBytes)}, sisa {formatBytes(fs.availableBytes)}</Text>
                <Text size="xs" tone="faint" numberOfLines={2}>{fs.device}, {fs.type}{fs.mounts.length > 1 ? `, juga di ${fs.mounts.slice(1).join(", ")}` : ""}</Text>
                {fs.inodesTotal && fs.inodesUsed !== undefined && fs.inodesUsed / fs.inodesTotal >= 0.8 ? (
                  <Text size="xs" style={{ color: t.warning }}>Inode terpakai {Math.round((fs.inodesUsed / fs.inodesTotal) * 100)}%. File baru bisa gagal dibuat meski ruang masih ada.</Text>
                ) : null}
              </View>
            );
          })}
        </Card>
      ) : null}

      {docker ? (
        <>
          <Text weight="600">Docker</Text>
          <Text size="xs" tone="subtle">Ruang yang dipakai Docker, dan berapa yang tidak dipakai lagi.</Text>
          <Card style={{ gap: 0 }}>
            {[
              { label: "Image", count: docker.images.count, bytes: docker.images.bytes, note: docker.images.reclaimableBytes ? `${formatBytes(docker.images.reclaimableBytes)} tidak dipakai container` : "" },
              { label: "Container", count: docker.containers.count, bytes: docker.containers.bytes, note: "" },
              { label: "Volume", count: docker.volumes.count, bytes: docker.volumes.bytes, note: docker.volumes.unusedCount ? `${docker.volumes.unusedCount} tidak dipakai container` : "" },
              { label: "Cache build", count: docker.buildCache.count, bytes: docker.buildCache.bytes, note: docker.buildCache.reclaimableBytes ? `${formatBytes(docker.buildCache.reclaimableBytes)} bisa dibersihkan` : "" },
            ].map((row, i) => (
              <Row key={row.label} style={{ paddingVertical: space(2.5), borderTopWidth: i ? 0.5 : 0, borderTopColor: t.line, alignItems: "flex-start" }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text size="sm">{row.label} <Text size="xs" tone="faint">{row.count}</Text></Text>
                  {row.note ? <Text size="xs" tone="subtle">{row.note}</Text> : null}
                </View>
                <Text size="sm">{formatBytes(row.bytes)}</Text>
              </Row>
            ))}
          </Card>
        </>
      ) : null}

      <Text weight="600">Folder terbesar</Text>
      <Text size="xs" tone="subtle">Ukur isi sebuah folder di satu filesystem. Bisa makan waktu untuk folder besar.</Text>
      <Card style={{ gap: space(3) }}>
        <Field label="Folder" value={folderPath} onChangeText={setFolderPath} autoCapitalize="none" autoCorrect={false} onSubmitEditing={() => void measure()} />
        <Button title={measuring ? "Mengukur…" : "Ukur"} size="sm" variant="primary" loading={measuring} icon={<FolderSearch size={14} color={t.accentFg} />} onPress={() => void measure()} />
        {folderError ? <Notice text={folderError} /> : null}
        {folders ? (
          <>
            <Row>
              <Pressable hitSlop={10} disabled={folders.path === "/" || measuring} onPress={() => void measure(parent(folders.path))} accessibilityLabel="Folder induk" style={{ opacity: folders.path === "/" ? 0.3 : 1 }}>
                <ArrowUp size={17} color={t.accent} />
              </Pressable>
              <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.mono, fontSize: 12, color: t.fgMuted }}>{folders.path}</Text>
              {folders.totalBytes !== undefined ? <Text size="sm" weight="600">{formatBytes(folders.totalBytes)}</Text> : null}
            </Row>
            {folders.folders.length === 0 ? <Text size="sm" tone="subtle">Tidak ada subfolder.</Text> : folders.folders.map((f) => (
              <Pressable key={f.path} disabled={measuring} onPress={() => void measure(f.path)} style={({ pressed }) => ({ gap: space(1), opacity: pressed ? 0.6 : 1 })}>
                <Row>
                  <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.mono, fontSize: 12 }}>{baseName(f.path)}</Text>
                  <Text size="sm" tone="muted">{formatBytes(f.bytes)}</Text>
                </Row>
                <Bar value={largest ? Math.max(1, (f.bytes / largest) * 100) : 0} color={t.fgMuted} />
              </Pressable>
            ))}
            {folders.skipped ? <Text size="xs" tone="faint">{folders.skipped} folder dilewati karena tidak ada izin baca.</Text> : null}
          </>
        ) : null}
      </Card>
      <DockerCleanup visible={cleanup} onClose={() => setCleanup(false)} onDone={() => void load()} />
    </Screen>
  );
}
