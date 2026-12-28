/** systemd timers and cron jobs, soonest first (console pages/ServerSchedule.svelte). */
import { router } from "expo-router";
import { CalendarClock, ScrollText } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useWatch } from "../../src/hooks/useResource";
import { Pressable, RefreshControl, View } from "react-native";
import { StatusDot } from "../../src/components/server/StatusDot";
import { logSelection, relativeTime, serverError } from "../../src/lib/server";
import { useSession } from "../../src/session/SessionProvider";
import { serverApi, type CronJob, type ScheduleResult, type TimerJob } from "../../src/shared/server";
import { fonts, space, useTheme } from "../../src/theme";
import { Card, EmptyState, Notice, Row, Screen, SearchField, Segmented, SkeletonList, Text } from "../../src/ui";

type Job = TimerJob | CronJob;
/** OnCalendar=*-*-* 00:00:00 reads better without its key; monotonic rules keep theirs. */
const rule = (text: string) => text.replace(/^OnCalendar=/, "");
const failed = (job: Job) => job.kind === "timer" && !!job.result && job.result !== "success";
const dt = (iso?: string) => (iso ? new Date(iso).toLocaleString("id-ID") : "");

export default function ScheduleScreen() {
  const t = useTheme();
  const { instanceId } = useSession();
  const [result, setResult] = useState<ScheduleResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"all" | "timer" | "cron">("all");
  const [now, setNow] = useState(Date.now());

  const load = useCallback(async () => {
    try { setResult(await serverApi.schedule()); setError(""); setNow(Date.now()); }
    catch (e) { setError(serverError(e, "Jadwal tidak bisa dimuat")); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);
  useEffect(() => { setResult(null); setLoading(true); void load(); }, [instanceId, load]);
  useWatch("/api/server/schedule", (raw) => { setResult(raw as NonNullable<typeof result>); setError(""); setNow(Date.now()); setLoading(false); }, load, 30000);
  // Only redraws the relative times; no request.
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(tick);
  }, []);

  const jobs = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list: Job[] = [...(kind !== "cron" ? result?.timers ?? [] : []), ...(kind !== "timer" ? result?.cron ?? [] : [])];
    return list
      .filter((j) => !q || (j.kind === "timer" ? [j.unit, j.description, j.activates, ...j.schedule] : [j.command, j.schedule, j.source, j.user]).some((v) => v?.toLowerCase().includes(q)))
      .sort((a, b) => (a.nextAt ?? "9").localeCompare(b.nextAt ?? "9"));
  }, [result, query, kind]);
  const total = (result?.timers.length ?? 0) + (result?.cron.length ?? 0);

  const openLogs = (job: TimerJob) => {
    if (!job.activates) return;
    logSelection.open([`systemd:${job.scope}:${job.activates}`]);
    router.push("/server/logs");
  };

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={t.fgSubtle} />}>
      <Text size="sm" tone="subtle">Timer systemd dan cron di server ini, diurutkan dari yang paling dekat berjalan.</Text>
      <SearchField value={query} onChangeText={setQuery} placeholder="Cari nama, perintah atau jadwal…" />
      <Segmented value={kind} onChange={setKind} options={[{ value: "all", label: "Semua" }, { value: "timer", label: "Timer systemd" }, { value: "cron", label: "Cron" }]} />
      {error ? <Notice text={error} /> : null}
      {(result?.warnings ?? []).map((w) => <Notice key={w} tone="warning" text={w} />)}
      {loading && !result ? <SkeletonList rows={6} /> : null}
      {result && jobs.length === 0 ? (
        <EmptyState icon={<CalendarClock size={28} color={t.fgFaint} />} title={total ? "Tidak ada jadwal yang cocok" : "Belum ada jadwal"}
          body={total ? "Ubah filter atau kata pencarian." : "Tidak ada timer systemd atau cron yang terbaca di server ini."} />
      ) : null}
      {jobs.length ? (
        <Card style={{ gap: 0 }}>
          {jobs.map((job, i) => (
            <View key={job.id} style={{ paddingVertical: space(2.5), gap: 3, borderTopWidth: i ? 0.5 : 0, borderTopColor: t.line }}>
              <Row style={{ alignItems: "flex-start" }}>
                <View style={{ flex: 1, gap: 2 }}>
                  {job.kind === "timer" ? (
                    <>
                      <Text size="sm" weight="500" numberOfLines={1}>{job.unit.replace(/\.timer$/, "")}{job.scope === "user" ? <Text size="xs" tone="faint">  user</Text> : null}</Text>
                      {job.description ? <Text size="xs" tone="subtle" numberOfLines={1}>{job.description}</Text> : null}
                    </>
                  ) : (
                    <>
                      <Text numberOfLines={2} style={{ fontFamily: fonts.mono, fontSize: 12, color: t.fg }}>{job.command}</Text>
                      <Text size="xs" tone="subtle" numberOfLines={1}>Cron, {job.source}{job.user ? `, ${job.user}` : ""}</Text>
                    </>
                  )}
                </View>
                {job.kind === "timer" && job.activates ? (
                  <Pressable hitSlop={10} accessibilityLabel={`Lihat log ${job.activates}`} onPress={() => openLogs(job)}><ScrollText size={17} color={t.accent} /></Pressable>
                ) : null}
              </Row>
              <Text numberOfLines={2} style={{ fontFamily: fonts.mono, fontSize: 11, color: t.fgSubtle }}>
                {job.kind === "timer" ? (job.schedule.length ? job.schedule.map(rule).join(" · ") : "—") : job.schedule}
              </Text>
              <Row style={{ gap: space(3), flexWrap: "wrap" }}>
                <Text size="xs" tone="muted">Berikutnya: {job.nextAt ? `${relativeTime(job.nextAt, now)} (${dt(job.nextAt)})` : job.kind === "cron" && job.schedule === "@reboot" ? "saat boot" : "—"}</Text>
                {job.kind === "timer" && job.lastAt ? (
                  <Row style={{ gap: 5 }}>
                    <StatusDot tone={failed(job) ? "danger" : "success"} size={7} />
                    <Text size="xs" tone="muted">Terakhir: {relativeTime(job.lastAt, now)}{job.result && job.result !== "success" ? `, ${job.result}` : ""}</Text>
                  </Row>
                ) : null}
              </Row>
            </View>
          ))}
        </Card>
      ) : null}
      {result?.cronFolders.length ? (
        <Card style={{ gap: space(2) }}>
          <Text weight="600" size="sm">Folder cron</Text>
          {result.cronFolders.map((f) => (
            <View key={f.path} style={{ gap: 2 }}>
              <Text style={{ fontFamily: fonts.mono, fontSize: 11, color: t.fgSubtle }}>{f.path}</Text>
              <Text style={{ fontFamily: fonts.mono, fontSize: 11, color: t.fgMuted }}>{f.scripts.join(", ") || "—"}</Text>
            </View>
          ))}
        </Card>
      ) : null}
      {result ? <Text size="xs" tone="subtle">{result.timers.length} timer, {result.cron.length} cron</Text> : null}
    </Screen>
  );
}
