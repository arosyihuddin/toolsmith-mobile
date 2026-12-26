import { RefreshControl, View } from "react-native";
import { useResource } from "../../src/hooks/useResource";
import { useSession } from "../../src/session/SessionProvider";
import { dashboardApi } from "../../src/shared/api";
import { space, useTheme } from "../../src/theme";
import { Card, Notice, Row, Screen, Text } from "../../src/ui";

const gb = (bytes?: number) => (bytes === undefined ? "–" : (bytes / 1024 ** 3).toFixed(1) + " GB");
const pct = (v?: number | null) => (v === undefined || v === null ? "–" : Math.round(v) + "%");

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card style={{ flex: 1, minWidth: "45%" }}>
      <Text size="xs" tone="subtle">{label}</Text>
      <Text size="xl" weight="600">{value}</Text>
    </Card>
  );
}

function Meter({ label, percent, detail }: { label: string; percent?: number | null; detail: string }) {
  const t = useTheme();
  const value = Math.max(0, Math.min(100, percent ?? 0));
  return (
    <View style={{ gap: space(1.5) }}>
      <Row style={{ justifyContent: "space-between" }}>
        <Text size="sm" tone="muted">{label}</Text>
        <Text size="sm" tone="subtle">{detail}</Text>
      </Row>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: t.surfaceHover, overflow: "hidden" }}>
        <View style={{ width: `${value}%`, height: 6, backgroundColor: value > 85 ? t.danger : t.fgMuted }} />
      </View>
    </View>
  );
}

export default function OverviewScreen() {
  const { instanceId } = useSession();
  const t = useTheme();
  const { data, error, loading, refreshing, refresh } = useResource(() => dashboardApi.snapshot(), [instanceId], { intervalMs: 15000 });
  const sys = data?.host?.system;
  const risk = data?.toolRiskCounts ?? {};

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.fgSubtle} />}>
            {error ? <Notice text={error} /> : null}
      {instanceId && !loading && data ? (
        <>
          <Row style={{ flexWrap: "wrap" }}>
            <Stat label="Approval menunggu" value={String(data.approvalCount ?? 0)} />
            <Stat label="Tool call hari ini" value={String(data.toolCallsToday ?? 0)} />
            <Stat label="Tool aktif" value={String(data.toolCount ?? 0)} />
            <Stat label="Risiko tinggi" value={String(risk.high ?? 0)} />
          </Row>
          <Card>
            <Text weight="600">{sys?.os?.hostname ?? "Host"}</Text>
            <Text size="sm" tone="subtle">{[sys?.os?.pretty_name, sys?.os?.architecture].filter(Boolean).join(" · ") || "–"}</Text>
            <View style={{ gap: space(3), marginTop: space(2) }}>
              <Meter label="CPU" percent={sys?.cpu?.usage_percent} detail={`${pct(sys?.cpu?.usage_percent)} · ${sys?.cpu?.logical_cores ?? "–"} core`} />
              <Meter label="Memori" percent={sys?.memory?.usage_percent} detail={`${gb(sys?.memory?.used_bytes)} / ${gb(sys?.memory?.total_bytes)}`} />
              <Meter label="Disk" percent={sys?.disk?.usage_percent} detail={`${gb(sys?.disk?.used_bytes)} / ${gb(sys?.disk?.total_bytes)}`} />
            </View>
          </Card>
          <Card>
            <Text weight="600">Risiko tool</Text>
            <Row style={{ justifyContent: "space-between" }}>
              {(["low", "medium", "high", "isolated"] as const).map((level) => (
                <View key={level} style={{ alignItems: "center", gap: 2 }}>
                  <Text size="lg" weight="600">{risk[level] ?? 0}</Text>
                  <Text size="xs" tone="subtle">{level}</Text>
                </View>
              ))}
            </Row>
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
