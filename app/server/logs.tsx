/**
 * Server logs: up to six services or log files merged by time, with history,
 * live lines, level and text filters (console pages/ServerLogs.svelte).
 * Lines are drawn in an inverted list so the newest stays at the bottom.
 */
import * as SecureStore from "expo-secure-store";
import { Stack } from "expo-router";
import { ChartColumn, Check, Eraser, Pause, Play, Plus, Share2, SlidersHorizontal, X } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Pressable, Share, View } from "react-native";
import { AccessSummary } from "../../src/components/server/AccessSummary";
import { StatusDot } from "../../src/components/server/StatusDot";
import { openLogStream } from "../../src/lib/logStream";
import { levelColor, logSelection, serviceOrder, SERVER_UNSUPPORTED, SOURCES, sourceMeta, statusMeta, serverError } from "../../src/lib/server";
import { useSession } from "../../src/session/SessionProvider";
import { errorMessage } from "../../src/shared/http";
import { serverApi, type CustomLogFile, type LogLevel, type LogLine, type ServerService } from "../../src/shared/server";
import { fonts, radius, space, useTheme } from "../../src/theme";
import { FormSheet } from "../../src/ui/FormSheet";
import { Picker } from "../../src/ui/Picker";
import { Button, Card, Field, Notice, Row, SearchField, SkeletonRows, Switch, Text } from "../../src/ui";

const MAX_SELECTED = 6;
const MAX_LINES = 5000;
const MAX_RENDER = 1500;
const LEVELS: LogLevel[] = ["error", "warn", "info", "debug"];
const WINDOWS = [
  { value: "lines:100", label: "100 baris terakhir", lines: 100, minutes: 0 },
  { value: "lines:300", label: "300 baris terakhir", lines: 300, minutes: 0 },
  { value: "lines:1000", label: "1.000 baris terakhir", lines: 1000, minutes: 0 },
  { value: "lines:2000", label: "2.000 baris terakhir", lines: 2000, minutes: 0 },
  { value: "time:15", label: "15 menit terakhir", lines: 2000, minutes: 15 },
  { value: "time:60", label: "1 jam terakhir", lines: 2000, minutes: 60 },
  { value: "time:360", label: "6 jam terakhir", lines: 2000, minutes: 360 },
  { value: "time:1440", label: "24 jam terakhir", lines: 2000, minutes: 1440 },
] as const;
type WindowValue = (typeof WINDOWS)[number]["value"];
type Row_ = LogLine & { seq: number };
type ViewRow = Row_ & { repeat: number };
const selKey = (id: string) => "toolsmith.serverLogSelection." + id;
const fileId = (path: string) => "file:" + path;

/** Stack-trace continuation lines take the level of the line they belong to. */
function continueLevels(incoming: LogLine[], last: LogLevel | undefined): LogLevel | undefined {
  for (const line of incoming) {
    if (/^\s+(at |File "|\.\.\. \d+ more)|^Caused by:/.test(line.text) && (last === "error" || last === "warn")) line.level = last;
    else last = line.level;
  }
  return last;
}

const clock = (iso?: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
};

export default function ServerLogsScreen() {
  const t = useTheme();
  const { instanceId } = useSession();
  const [services, setServices] = useState<ServerService[]>([]);
  const [files, setFiles] = useState<CustomLogFile[]>([]);
  const [selected, setSelected] = useState<string[] | null>(null);
  const [lines, setLines] = useState<Row_[]>([]);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [warnings, setWarnings] = useState<string[]>([]);
  const [live, setLive] = useState(true);
  const [paused, setPaused] = useState(false);
  const [pausedCount, setPausedCount] = useState(0);
  const [dropped, setDropped] = useState(0);
  const [stream, setStream] = useState<"off" | "connecting" | "on" | "error">("off");
  const [windowValue, setWindowValue] = useState<WindowValue>("lines:300");
  const [levels, setLevels] = useState<Set<LogLevel>>(new Set(LEVELS));
  const [query, setQuery] = useState("");
  const [useRegex, setUseRegex] = useState(false);
  const [collapse, setCollapse] = useState(true);
  const [summary, setSummary] = useState(false);
  const [picker, setPicker] = useState(false);
  const [pickerQuery, setPickerQuery] = useState("");
  const [options, setOptions] = useState(false);
  const [newPath, setNewPath] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [fileError, setFileError] = useState("");
  const [unsupported, setUnsupported] = useState(false);

  const seq = useRef(0);
  const pausedRef = useRef(false);
  const pausedBuffer = useRef<Row_[]>([]);
  const lastLevel = useRef<Record<string, LogLevel | undefined>>({});
  const historyWindow = WINDOWS.find((w) => w.value === windowValue) ?? WINDOWS[1];

  const byId = useMemo(() => new Map(services.map((s) => [s.id, s])), [services]);
  const nameOf = useCallback((id: string) => byId.get(id)?.name ?? files.find((f) => fileId(f.path) === id)?.label ?? id.replace(/^file:/, ""), [byId, files]);
  const nginxSelected = selected?.find((id) => id.startsWith("nginx:site:")) ?? selected?.find((id) => id === "nginx:server");

  // Selection: a hand-off from a service detail wins; otherwise the last one on this device.
  useEffect(() => {
    setSelected(null); setLines([]);
    if (!instanceId) return;
    const handed = logSelection.take();
    if (handed.length) { setSelected(handed); return; }
    void SecureStore.getItemAsync(selKey(instanceId)).then((raw) => {
      try { const v = JSON.parse(raw ?? "[]") as unknown; setSelected(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, MAX_SELECTED) : []); }
      catch { setSelected([]); }
    }).catch(() => setSelected([]));
  }, [instanceId]);
  useEffect(() => {
    if (instanceId && selected) void SecureStore.setItemAsync(selKey(instanceId), JSON.stringify(selected)).catch(() => undefined);
  }, [instanceId, selected]);

  useEffect(() => {
    serverApi.overview().then((o) => { setServices(o.services); setUnsupported(false); }).catch((e) => setUnsupported(serverError(e, "") === SERVER_UNSUPPORTED));
    serverApi.logFiles().then(setFiles).catch(() => undefined);
  }, [instanceId]);

  const append = useCallback((incoming: LogLine[]) => {
    const rows = incoming.map((l) => ({ ...l, seq: seq.current++ }));
    if (pausedRef.current) {
      pausedBuffer.current = pausedBuffer.current.concat(rows).slice(-MAX_LINES);
      setPausedCount(pausedBuffer.current.length);
      return;
    }
    setLines((prev) => { const next = prev.concat(rows); return next.length > MAX_LINES ? next.slice(-MAX_LINES) : next; });
  }, []);

  // History for the selection, then the live stream.
  const token = useRef(0);
  useEffect(() => {
    if (!selected) return;
    const ids = [...selected];
    const my = ++token.current;
    setLines([]); setErrors({}); setWarnings([]); setDropped(0); pausedBuffer.current = []; setPausedCount(0); lastLevel.current = {};
    if (!ids.length) return;
    setLoading(true);
    const since = historyWindow.minutes ? new Date(Date.now() - historyWindow.minutes * 60_000).toISOString() : undefined;
    void Promise.all(ids.map(async (id) => {
      try { return { id, result: await serverApi.logs(id, { lines: historyWindow.lines, since }) }; }
      catch (e) { return { id, error: serverError(e, "Log tidak bisa dimuat") }; }
    })).then((results) => {
      if (my !== token.current) return;
      const merged: LogLine[] = [];
      const nextErrors: Record<string, string> = {};
      const nextWarnings: string[] = [];
      for (const r of results) {
        if ("error" in r) { nextErrors[r.id] = r.error!; continue; }
        const tagged = r.result!.lines.map((l) => ({ ...l, service: r.id }));
        lastLevel.current[r.id] = continueLevels(tagged, undefined);
        merged.push(...tagged);
        nextWarnings.push(...r.result!.warnings.map((w) => nameOf(r.id) + ": " + w));
      }
      if (ids.length > 1) merged.sort((a, b) => (a.t && b.t ? a.t.localeCompare(b.t) : 0));
      setErrors(nextErrors); setWarnings(nextWarnings);
      setLines(merged.slice(-MAX_LINES).map((l) => ({ ...l, seq: seq.current++ })));
      setLoading(false);
    });
    // nameOf changes as services load; the history does not need to reload for it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, windowValue]);

  useEffect(() => {
    if (!live || !selected?.length || loading) { setStream("off"); return; }
    let stop: (() => void) | null = null;
    let disposed = false;
    const connect = () => {
      setStream("connecting");
      stop = openLogStream(selected, {
        onReady: () => !disposed && setStream("on"),
        onLines: (incoming, d) => {
          if (disposed) return;
          for (const id of new Set(incoming.map((l) => l.service!))) lastLevel.current[id] = continueLevels(incoming.filter((l) => l.service === id), lastLevel.current[id]);
          append(incoming);
          if (d) setDropped((n) => n + d);
        },
        onSourceError: (id, error) => !disposed && setErrors((e) => ({ ...e, [id]: "Live: " + error })),
        onClose: (status, message) => {
          if (disposed) return;
          if (status === -1) { connect(); return; }
          setStream("error");
          if (message) setErrors((e) => ({ ...e, live: message }));
        },
      });
    };
    connect();
    return () => { disposed = true; stop?.(); };
  }, [live, selected, loading, append]);

  const matcher = useMemo((): { test: (s: string) => boolean; error?: string } => {
    const q = query.trim();
    if (!q) return { test: () => true };
    if (useRegex) {
      try { const re = new RegExp(q, "i"); return { test: (s) => re.test(s) }; }
      catch (e) { return { test: () => true, error: (e as Error).message }; }
    }
    const lower = q.toLowerCase();
    return { test: (s) => s.toLowerCase().includes(lower) };
  }, [query, useRegex]);

  const levelCounts = useMemo(() => {
    const c: Record<LogLevel, number> = { error: 0, warn: 0, info: 0, debug: 0 };
    for (const l of lines) c[l.level ?? "info"]++;
    return c;
  }, [lines]);

  const view = useMemo(() => {
    const out: ViewRow[] = [];
    for (const l of lines) {
      if (!levels.has(l.level ?? "info") || !matcher.test(l.text)) continue;
      const prev = out[out.length - 1];
      if (collapse && prev && prev.service === l.service && prev.text === l.text) { prev.repeat++; continue; }
      out.push({ ...l, repeat: 1 });
    }
    return out;
  }, [lines, levels, matcher, collapse]);
  const rendered = useMemo(() => (view.length > MAX_RENDER ? view.slice(-MAX_RENDER) : view).slice().reverse(), [view]);

  const toggle = (id: string) => setSelected((s) => {
    const cur = s ?? [];
    return cur.includes(id) ? cur.filter((x) => x !== id) : cur.length < MAX_SELECTED ? [...cur, id] : cur;
  });
  const toggleLevel = (lv: LogLevel) => setLevels((prev) => { const n = new Set(prev); if (n.has(lv)) n.delete(lv); else n.add(lv); return n.size ? n : new Set(LEVELS); });
  const pause = () => { pausedRef.current = true; setPaused(true); };
  const resume = () => {
    pausedRef.current = false; setPaused(false);
    const rows = pausedBuffer.current; pausedBuffer.current = []; setPausedCount(0);
    if (rows.length) setLines((prev) => prev.concat(rows).slice(-MAX_LINES));
  };
  const share = () => {
    const multi = (selected?.length ?? 0) > 1;
    const text = view.slice(-MAX_RENDER).map((r) => [r.t ?? "", multi ? "[" + nameOf(r.service ?? "") + "]" : "", r.repeat > 1 ? `(x${r.repeat})` : "", r.text].filter(Boolean).join(" ")).join("\n");
    void Share.share({ message: text || "(kosong)" });
  };

  async function addFile() {
    setFileError("");
    const path = newPath.trim();
    if (!path.startsWith("/")) { setFileError("Tulis path lengkap yang diawali /, misalnya /var/log/app/app.log."); return; }
    try {
      setFiles(await serverApi.saveLogFiles([...files, { path, label: newLabel.trim() || undefined }]));
      setNewPath(""); setNewLabel("");
      setSelected((s) => ((s ?? []).length < MAX_SELECTED ? [...(s ?? []), fileId(path)] : s));
    } catch (e) { setFileError(errorMessage(e, "File log tidak bisa disimpan")); }
  }
  async function removeFile(path: string) {
    try { setFiles(await serverApi.saveLogFiles(files.filter((f) => f.path !== path))); setSelected((s) => (s ?? []).filter((id) => id !== fileId(path))); }
    catch (e) { setFileError(errorMessage(e, "File log tidak bisa dihapus")); }
  }

  const pickable = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    const matching = services.filter((s) => s.hasLogs && (!q || s.name.toLowerCase().includes(q) || s.source.includes(q) || s.group?.toLowerCase().includes(q)));
    return SOURCES.map((src) => ({ source: src, items: matching.filter((s) => s.source === src).sort(serviceOrder) })).filter((g) => g.items.length);
  }, [services, pickerQuery]);

  const checkRow = (id: string, title: string, sub: string, dot: ReturnType<typeof statusDot> | null, onRemove?: () => void) => {
    const on = !!selected?.includes(id);
    const full = !on && (selected?.length ?? 0) >= MAX_SELECTED;
    return (
      <Row key={id} style={{ paddingVertical: space(2), opacity: full ? 0.45 : 1 }}>
        <Pressable onPress={() => toggle(id)} disabled={full} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: space(2.5) }}>
          <View style={{ width: 20, height: 20, borderRadius: 5, borderWidth: 1.5, borderColor: on ? t.accent : t.fgFaint, backgroundColor: on ? t.accent : "transparent", alignItems: "center", justifyContent: "center" }}>
            {on ? <Check size={13} color={t.accentFg} strokeWidth={3} /> : null}
          </View>
          <View style={{ flex: 1 }}>
            <Text size="sm" numberOfLines={1}>{title}</Text>
            {sub ? <Text size="xs" tone="faint" numberOfLines={1}>{sub}</Text> : null}
          </View>
          {dot ? <StatusDot tone={dot} /> : null}
        </Pressable>
        {onRemove ? <Pressable hitSlop={10} onPress={onRemove} style={{ paddingLeft: space(3) }}><X size={15} color={t.fgFaint} /></Pressable> : null}
      </Row>
    );
  };
  const statusDot = (s: ServerService) => statusMeta[s.status].dot;

  const statusText = !live ? "Live mati" : stream === "on" ? (paused ? `Dijeda · ${pausedCount} baris baru` : "Live") : stream === "connecting" ? "Menghubungkan…" : stream === "error" ? "Live terputus" : "—";

  // Fixed at the top: the log list below is inverted, so anything inside it would sit above the newest lines.
  const toolbar = (
    <View style={{ gap: space(2.5), paddingHorizontal: space(4), paddingTop: space(3), paddingBottom: space(2.5), borderBottomWidth: 0.5, borderBottomColor: t.line, backgroundColor: t.surface }}>
      {unsupported ? <Notice tone="warning" text={SERVER_UNSUPPORTED} /> : null}
      <Row>
        <Pressable onPress={() => setPicker(true)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.pill, backgroundColor: pressed ? t.surfaceHover : t.button, paddingHorizontal: space(3), paddingVertical: 6, flexShrink: 1 })}>
          <Plus size={14} color={t.accent} />
          <Text size="sm" numberOfLines={1} style={{ color: t.accent, flexShrink: 1 }}>
            {selected?.length ? selected.map(nameOf).join(", ") : "Pilih sumber log"}
          </Text>
        </Pressable>
        <View style={{ flex: 1 }} />
        <Pressable hitSlop={8} onPress={() => setOptions(true)} accessibilityLabel="Opsi log"><SlidersHorizontal size={19} color={t.accent} /></Pressable>
      </Row>
      {selected?.length ? (
        <>
          <SearchField value={query} onChangeText={setQuery} placeholder={useRegex ? "Regex, misalnya timeout|5\\d\\d" : "Cari di log…"} autoCapitalize="none" autoCorrect={false} />
          <Row style={{ flexWrap: "wrap", gap: space(1.5) }}>
            {LEVELS.map((lv) => {
              const on = levels.has(lv);
              return (
                <Pressable key={lv} onPress={() => toggleLevel(lv)} style={{ borderRadius: radius.pill, borderWidth: 1, borderColor: on ? levelColor(lv, t) : t.line, paddingHorizontal: space(2.5), paddingVertical: 3, opacity: on ? 1 : 0.45 }}>
                  <Text size="xs" style={{ color: levelColor(lv, t) }}>{lv} {levelCounts[lv]}</Text>
                </Pressable>
              );
            })}
          </Row>
          <Row>
            <StatusDot tone={stream === "on" ? "success" : stream === "connecting" ? "warning" : stream === "error" ? "danger" : "muted"} />
            <Text size="xs" tone="subtle" style={{ flex: 1 }} numberOfLines={1}>
              {statusText}{dropped ? ` · ${dropped} baris terlewat` : ""} · {historyWindow.label}
            </Text>
            {live ? (
              <Pressable hitSlop={8} onPress={paused ? resume : pause} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                {paused ? <Play size={15} color={t.accent} /> : <Pause size={15} color={t.accent} />}
                <Text size="xs" style={{ color: t.accent }}>{paused ? "Lanjutkan" : "Jeda"}</Text>
              </Pressable>
            ) : null}
          </Row>
          {matcher.error ? <Notice text={matcher.error} /> : null}
          {stream === "error" ? <Notice tone="warning" text="Live terputus, mungkin karena terlalu banyak stream log yang terbuka. Tarik layar ke bawah atau matikan lalu nyalakan Live." /> : null}
          {Object.entries(errors).map(([id, e]) => <Notice key={id} text={(id === "live" ? "" : nameOf(id) + ": ") + e} />)}
        </>
      ) : null}
    </View>
  );

  // Top of the inverted list: shown when scrolled back to the oldest lines.
  const listTop = (
    <View style={{ gap: space(3), paddingBottom: space(3) }}>
      {!selected?.length ? <Text size="sm" tone="subtle">Pilih sampai enam service atau file. Log-nya digabung dan diurutkan menurut waktu.</Text> : null}
      {warnings.map((w) => <Notice key={w} tone="warning" text={w} />)}
      {summary && nginxSelected ? <AccessSummary id={nginxSelected} /> : null}
      {view.length > MAX_RENDER ? <Text size="xs" tone="faint">Menampilkan {MAX_RENDER} baris terakhir dari {view.length}.</Text> : null}
    </View>
  );

  const multi = (selected?.length ?? 0) > 1;
  const colorFor = (id?: string) => [t.info, t.accent, t.success, t.warning, t.fg, t.danger][Math.max(0, selected?.indexOf(id ?? "") ?? 0) % 6];

  return (
    <View style={{ flex: 1, backgroundColor: t.surface }}>
      <Stack.Screen options={{
        headerRight: () => (
          <Row style={{ gap: space(5) }}>
            {nginxSelected ? <Pressable hitSlop={10} accessibilityLabel="Ringkasan access log" onPress={() => setSummary((v) => !v)}><ChartColumn size={19} color={summary ? t.accent : t.fgSubtle} /></Pressable> : null}
            <Pressable hitSlop={10} accessibilityLabel="Bagikan hasil filter" onPress={share}><Share2 size={19} color={t.accent} /></Pressable>
            <Pressable hitSlop={10} accessibilityLabel="Kosongkan tampilan" onPress={() => { setLines([]); pausedBuffer.current = []; setPausedCount(0); }}><Eraser size={19} color={t.accent} /></Pressable>
          </Row>
        ),
      }} />
      {toolbar}
      {selected?.length && loading ? <View style={{ padding: space(4) }}><SkeletonRows rows={12} /></View> : null}
      {selected?.length && !loading && lines.length === 0 ? <Text size="sm" tone="subtle" style={{ padding: space(4) }}>Belum ada log dari sumber ini.</Text> : null}
      {!loading && lines.length > 0 && view.length === 0 ? <Text size="sm" tone="subtle" style={{ padding: space(4) }}>Tidak ada baris yang cocok dengan filter.</Text> : null}
      <FlatList
        style={{ flex: 1 }}
        inverted
        data={loading ? [] : rendered}
        keyExtractor={(r) => String(r.seq)}
        ListFooterComponent={listTop}
        contentContainerStyle={{ padding: space(4) }}
        initialNumToRender={60}
        windowSize={9}
        renderItem={({ item: r }) => (
          <View style={{ flexDirection: "row", gap: space(2), paddingVertical: 1 }}>
            <Text style={{ fontFamily: fonts.mono, fontSize: 10.5, color: t.fgFaint, width: 54 }}>{clock(r.t)}</Text>
            <Text selectable style={{ flex: 1, fontFamily: fonts.mono, fontSize: 11, lineHeight: 16, color: levelColor(r.level, t) }}>
              {multi ? <Text style={{ fontFamily: fonts.mono, fontSize: 11, color: colorFor(r.service) }}>[{nameOf(r.service ?? "")}] </Text> : null}
              {r.text}
              {r.repeat > 1 ? <Text style={{ fontFamily: fonts.mono, fontSize: 11, color: t.fgFaint }}>  ×{r.repeat}</Text> : null}
            </Text>
          </View>
        )}
      />

      <FormSheet visible={picker} title="Pilih sumber log" onClose={() => setPicker(false)} confirmLabel="Selesai" onConfirm={() => setPicker(false)}>
        <SearchField value={pickerQuery} onChangeText={setPickerQuery} placeholder="Cari service…" autoCapitalize="none" />
        <Text size="xs" tone="faint">{selected?.length ?? 0} dari {MAX_SELECTED} dipilih</Text>
        {pickable.map((g) => (
          <View key={g.source}>
            <Text size="xs" tone="subtle" weight="600" style={{ textTransform: "uppercase", letterSpacing: 0.5 }}>{sourceMeta[g.source].label}</Text>
            {g.items.map((s) => checkRow(s.id, s.name, s.group ?? s.description ?? "", statusDot(s)))}
          </View>
        ))}
        {!services.length && !unsupported ? <SkeletonRows rows={6} /> : null}
        <View style={{ gap: space(2) }}>
          <Text size="xs" tone="subtle" weight="600" style={{ textTransform: "uppercase", letterSpacing: 0.5 }}>File log</Text>
          {files.map((f) => checkRow(fileId(f.path), f.label || f.path, f.label ? f.path : "", null, () => void removeFile(f.path)))}
          <Field label="Path file log" value={newPath} onChangeText={setNewPath} placeholder="/var/log/app/app.log" autoCapitalize="none" autoCorrect={false} />
          <Field label="Nama (opsional)" value={newLabel} onChangeText={setNewLabel} />
          {fileError ? <Notice text={fileError} /> : null}
          <Button title="Tambah file log" size="sm" disabled={!newPath.trim()} onPress={() => void addFile()} />
        </View>
      </FormSheet>

      <FormSheet visible={options} title="Opsi log" onClose={() => setOptions(false)} confirmLabel="Selesai" onConfirm={() => setOptions(false)}>
        <Picker<WindowValue> label="Rentang log" value={windowValue} onChange={setWindowValue} options={WINDOWS.map((w) => ({ value: w.value, label: w.label }))} />
        <Row style={{ justifyContent: "space-between" }}>
          <View style={{ flex: 1 }}><Text>Live</Text><Text size="xs" tone="subtle">Tampilkan baris baru begitu ditulis</Text></View>
          <Switch value={live} onValueChange={setLive} />
        </Row>
        <Row style={{ justifyContent: "space-between" }}>
          <Text style={{ flex: 1 }}>Lipat baris berulang</Text>
          <Switch value={collapse} onValueChange={setCollapse} />
        </Row>
        <Row style={{ justifyContent: "space-between" }}>
          <Text style={{ flex: 1 }}>Pakai regex</Text>
          <Switch value={useRegex} onValueChange={setUseRegex} />
        </Row>
      </FormSheet>
    </View>
  );
}
