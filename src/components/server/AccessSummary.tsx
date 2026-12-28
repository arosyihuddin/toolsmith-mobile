/** Nginx access-log summary (console features/server/AccessSummaryPanel.svelte). */
import { useEffect, useState } from "react";
import { View } from "react-native";
import { formatBytes } from "../../lib/server";
import { errorMessage } from "../../shared/http";
import { serverApi, type AccessSummary as Summary } from "../../shared/server";
import { fonts, radius, space, useTheme } from "../../theme";
import { Card, Notice, Row, Skeleton, Text } from "../../ui";

export function AccessSummary({ id }: { id: string }) {
  const t = useTheme();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setSummary(null); setError("");
    serverApi.nginxSummary(id).then((v) => { if (active) setSummary(v); }, (e) => { if (active) setError(errorMessage(e, "Gagal membaca access log")); });
    return () => { active = false; };
  }, [id]);

  if (error) return <Notice text={error} />;
  if (!summary) return <Card><Skeleton height={64} /></Card>;
  const pct = (v: number) => (summary.requests ? (v / summary.requests) * 100 : 0);
  const colors = { "2xx": t.success, "3xx": t.info, "4xx": t.warning, "5xx": t.danger } as const;
  const dt = (iso?: string) => (iso ? new Date(iso).toLocaleString("id-ID") : "");
  const blocks = [
    { title: "Endpoint paling sering error", rows: summary.topErrorPaths.map((r) => ({ key: r.status + r.path, label: r.path, tag: String(r.status), count: r.count, color: r.status >= 500 ? t.danger : t.warning })) },
    { title: "Endpoint teratas", rows: summary.topPaths.map((r) => ({ key: r.path, label: r.path, tag: "", count: r.count, color: t.fgMuted })) },
    { title: "IP teratas", rows: summary.topIps.map((r) => ({ key: r.ip, label: r.ip, tag: "", count: r.count, color: t.fgMuted })) },
  ];

  return (
    <Card style={{ gap: space(3) }}>
      <View style={{ gap: 2 }}>
        <Text weight="600">{summary.requests.toLocaleString("id-ID")} request <Text size="sm" tone="subtle">dalam {summary.lines.toLocaleString("id-ID")} baris terakhir access log</Text></Text>
        {summary.from ? <Text size="xs" tone="faint">{dt(summary.from)} – {dt(summary.to)}</Text> : null}
      </View>
      <View style={{ height: 8, borderRadius: radius.pill, overflow: "hidden", flexDirection: "row", backgroundColor: t.surfaceHover }}>
        {(["2xx", "3xx", "4xx", "5xx"] as const).map((k) => <View key={k} style={{ width: `${pct(summary.status[k])}%`, backgroundColor: colors[k] }} />)}
      </View>
      <Row style={{ flexWrap: "wrap", gap: space(3) }}>
        {(["2xx", "3xx", "4xx", "5xx"] as const).map((k) => (
          <Row key={k} style={{ gap: 5 }}><View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors[k] }} /><Text size="xs" tone="muted">{k} {summary.status[k]}</Text></Row>
        ))}
        <Text size="xs" tone="muted">Transfer {formatBytes(summary.bytes)}</Text>
      </Row>
      {blocks.map((b) => (
        <View key={b.title} style={{ gap: space(1) }}>
          <Text size="xs" tone="subtle">{b.title}</Text>
          {b.rows.length === 0 ? <Text size="xs" tone="subtle">Tidak ada</Text> : b.rows.slice(0, 5).map((r) => (
            <Row key={r.key} style={{ gap: space(2) }}>
              {r.tag ? <Text style={{ fontFamily: fonts.mono, fontSize: 11, color: r.color, width: 30 }}>{r.tag}</Text> : null}
              <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.mono, fontSize: 11, color: t.fgMuted }}>{r.label}</Text>
              <Text size="xs" tone="subtle">{r.count}</Text>
            </Row>
          ))}
        </View>
      ))}
    </Card>
  );
}
