/**
 * Host panels shared by Overview and Server Mode's Resources: stat grid,
 * sparklines, and the System, GPU & Storage and Runtime & Network panels.
 */
import { ArrowRight } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Line, Polyline } from "react-native-svg";
import type { SystemTelemetry } from "../shared/types";
import { radius, space, useTheme } from "../theme";
import { Badge, Card, Row, Text } from "../ui";

export const uptimeLabel = (seconds?: number) => {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return "—";
  const d = Math.floor(seconds / 86400), h = Math.floor((seconds % 86400) / 3600), m = Math.floor((seconds % 3600) / 60);
  return [d ? `${d}h` : "", `${h}j`, `${m}m`].filter(Boolean).join(" ");
};
export const gib = (b?: number) => (b == null ? null : b / 1024 ** 3);
export const nf = new Intl.NumberFormat();
export const logTone = (s: string) => (s === "success" ? "success" : s === "error" ? "danger" : "warning");

export type Sample = { cpu: number | null; mem: number | null; gpu: number | null };

export function SectionHead({ title, link, onPress }: { title: string; link?: string; onPress?: () => void }) {
  const t = useTheme();
  return (
    <Row style={{ justifyContent: "space-between", marginTop: space(3) }}>
      <Text size="lg" weight="600">{title}</Text>
      {link ? (
        <Pressable onPress={onPress} hitSlop={8}>
          <Row style={{ gap: 3 }}><Text size="sm" tone="subtle">{link}</Text><ArrowRight size={14} color={t.fgSubtle} /></Row>
        </Pressable>
      ) : null}
    </Row>
  );
}

/** Grid of cells separated by hairlines, like the console's stat strip. */
export function CellGrid({ cells, columns }: { cells: React.ReactNode[]; columns: number }) {
  const t = useTheme();
  return (
    <View style={{ borderRadius: radius.md, backgroundColor: t.line, overflow: "hidden", flexDirection: "row", flexWrap: "wrap", gap: StyleSheet.hairlineWidth }}>
      {cells.map((cell, i) => (
        <View key={i} style={{ width: `${100 / columns}%`, flexGrow: 1, flexBasis: `${100 / columns - 1}%`, backgroundColor: t.surfaceRaised }}>{cell}</View>
      ))}
    </View>
  );
}

export function Stat({ label, value, onPress }: { label: string; value: string; onPress?: () => void }) {
  const t = useTheme();
  return (
    <Pressable disabled={!onPress} onPress={onPress} style={({ pressed }) => ({ paddingHorizontal: space(4), paddingVertical: space(3.5), backgroundColor: pressed ? t.surfaceHover : "transparent", gap: 4 })}>
      <Text size="sm" tone="subtle" numberOfLines={1}>{label}</Text>
      <Text size="xl" weight="600" numberOfLines={1}>{value}</Text>
    </Pressable>
  );
}

export function Spark({ label, note, value, points, color }: { label: string; note: string; value: number | null; points: (number | null)[]; color: string }) {
  const t = useTheme();
  const coords = points.map((v, i) => (v == null ? null : `${points.length < 2 ? 0 : (i / (points.length - 1)) * 100},${40 - (v / 100) * 38}`)).filter(Boolean).join(" ");
  return (
    <View style={{ paddingHorizontal: space(4), paddingTop: space(3.5), paddingBottom: space(3) }}>
      <Row style={{ justifyContent: "space-between", alignItems: "baseline" }}>
        <Text weight="500">{label}</Text>
        <Text size="lg" weight="600">{value == null ? "—" : value.toFixed(0) + "%"}</Text>
      </Row>
      <Text size="xs" tone="faint" numberOfLines={1}>{note}</Text>
      <Svg viewBox="0 0 100 40" preserveAspectRatio="none" width="100%" height={64} style={{ marginTop: space(2) }}>
        <Line x1="0" x2="100" y1="39.5" y2="39.5" stroke={t.line} strokeWidth={1} />
        {points.filter((p) => p != null).length > 1 ? <Polyline points={coords} fill="none" stroke={color} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" /> : null}
      </Svg>
    </View>
  );
}

export function Panel({ title, tag, children }: { title: string; tag?: string; children: React.ReactNode }) {
  return (
    <Card style={{ gap: space(3) }}>
      <Row style={{ justifyContent: "space-between" }}>
        <Text weight="600">{title}</Text>
        {tag ? <Badge label={tag} tone="success" /> : null}
      </Row>
      {children}
    </Card>
  );
}

export function KV({ label, value }: { label: string; value?: string | number | null }) {
  return (
    <View style={{ flexBasis: "48%", flexGrow: 1, gap: 2 }}>
      <Text size="xs" tone="faint">{label}</Text>
      <Text size="sm" weight="500" numberOfLines={1}>{value == null || value === "" ? "—" : String(value)}</Text>
    </View>
  );
}

export function Bar({ value, color }: { value: number | null; color: string }) {
  const t = useTheme();
  return (
    <View style={{ height: 6, borderRadius: radius.pill, backgroundColor: t.surfaceHover, overflow: "hidden" }}>
      <View style={{ width: `${Math.max(0, Math.min(100, value ?? 0))}%`, height: 6, borderRadius: radius.pill, backgroundColor: color }} />
    </View>
  );
}

export function SystemPanel({ system, transport }: { system: SystemTelemetry; transport?: string }) {
  const t = useTheme();
  return (
    <Panel title="System" tag="LIVE">
      <View style={{ borderRadius: radius.md, backgroundColor: t.surface, padding: space(3), gap: 2 }}>
        <Text size="xs" tone="faint">Host</Text>
        <Text weight="500" numberOfLines={1}>{system.os?.hostname ?? "—"}</Text>
        <Text size="sm" tone="subtle" numberOfLines={1}>{system.os?.pretty_name ?? system.os?.platform ?? "—"} · {system.os?.architecture ?? "—"}</Text>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: space(3), columnGap: space(3) }}>
        <KV label="Kernel" value={system.os?.kernel} />
        <KV label="Desktop" value={system.desktop?.environment} />
        <KV label="Display" value={system.desktop?.display_server} />
        <KV label="Transport" value={transport} />
      </View>
    </Panel>
  );
}

export function StoragePanel({ system }: { system: SystemTelemetry }) {
  const t = useTheme();
  const devices = system.gpu?.devices ?? [];
  const gpu = devices[0];
  const disk = system.disk;
  return (
    <Panel title="GPU & Storage" tag="LIVE">
      {gpu ? (
        <View style={{ borderRadius: radius.md, backgroundColor: t.surface, padding: space(3), gap: space(2) }}>
          <Row style={{ justifyContent: "space-between" }}>
            <Text size="sm" tone="subtle">GPU{devices.length > 1 ? ` · ${devices.length} devices` : ""}</Text>
            <Text size="sm" weight="500" numberOfLines={1} style={{ flexShrink: 1 }}>{gpu.name ?? "Unknown GPU"}</Text>
          </Row>
          <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: space(2) }}>
            <KV label="Util" value={gpu.utilization_gpu_percent == null ? null : gpu.utilization_gpu_percent + "%"} />
            <KV label="Temp" value={gpu.temperature_c == null ? null : gpu.temperature_c + "°C"} />
            <KV label="VRAM" value={gpu.memory_used_mib == null ? null : `${gpu.memory_used_mib} / ${gpu.memory_total_mib ?? "—"} MiB`} />
            <KV label="Power" value={gpu.power_draw_w == null ? null : gpu.power_draw_w + " W"} />
          </View>
        </View>
      ) : (
        <View style={{ borderRadius: radius.md, borderWidth: 1, borderStyle: "dashed", borderColor: t.line, padding: space(4), alignItems: "center" }}>
          <Text size="sm" tone="subtle">Tidak ada telemetri GPU.</Text>
        </View>
      )}
      <View style={{ gap: space(2) }}>
        <Row style={{ justifyContent: "space-between" }}>
          <Text size="sm" tone="muted">Disk {disk?.path ?? ""}</Text>
          <Text size="sm" tone="subtle">{gib(disk?.used_bytes)?.toFixed(1) ?? "—"} / {gib(disk?.total_bytes)?.toFixed(1) ?? "—"} GiB</Text>
        </Row>
        <Bar value={disk?.usage_percent ?? null} color={(disk?.usage_percent ?? 0) > 90 ? t.danger : t.accent} />
      </View>
    </Panel>
  );
}

export function RuntimePanel({ system }: { system: SystemTelemetry }) {
  const t = useTheme();
  const runtimes = Object.entries(system.runtime ?? {});
  const interfaces = system.network?.interfaces ?? [];
  const up = interfaces.filter((n) => n.up).length;
  const box = { borderRadius: radius.sm, backgroundColor: t.surface, paddingHorizontal: space(2.5), paddingVertical: space(2) };
  return (
    <Panel title="Runtime & Network" tag="LIVE">
      <Row style={{ justifyContent: "space-between" }}>
        <Text size="xs" tone="faint" weight="600" style={{ textTransform: "uppercase", letterSpacing: 0.6 }}>Runtimes</Text>
        <Text size="xs" tone="faint">{runtimes.length}</Text>
      </Row>
      <View style={{ gap: space(1.5) }}>
        {runtimes.length === 0 ? <Text size="sm" tone="subtle">Tidak ada runtime terdeteksi.</Text> : runtimes.map(([name, version]) => (
          <Row key={name} style={[box, { justifyContent: "space-between" }]}>
            <Text size="sm" tone="subtle" numberOfLines={1} style={{ flexShrink: 1 }}>{name}</Text>
            <Text size="sm" weight="500" tone="muted">{version ?? "tidak terpasang"}</Text>
          </Row>
        ))}
      </View>
      <Row style={{ justifyContent: "space-between", marginTop: space(1) }}>
        <Text size="xs" tone="faint" weight="600" style={{ textTransform: "uppercase", letterSpacing: 0.6 }}>Network interfaces</Text>
        <Text size="xs" tone="faint">{up} / {interfaces.length} up</Text>
      </Row>
      <View style={{ gap: space(1.5) }}>
        {interfaces.map((n) => (
          <Row key={n.name} style={[box, { justifyContent: "space-between" }]}>
            <Row style={{ gap: space(2), flexShrink: 1 }}>
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: n.up ? t.success : t.fgFaint }} />
              <Text size="sm" numberOfLines={1} style={{ flexShrink: 1 }}>{n.name}</Text>
            </Row>
            <Text size="xs" tone="subtle">{(n.families ?? []).join(", ") || `${n.address_count} alamat`}</Text>
          </Row>
        ))}
      </View>
    </Panel>
  );
}

