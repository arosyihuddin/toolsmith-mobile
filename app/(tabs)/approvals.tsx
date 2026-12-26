import { useState } from "react";
import { Alert, RefreshControl, View } from "react-native";
import { useResource } from "../../src/hooks/useResource";
import { useSession } from "../../src/session/SessionProvider";
import { approvalsApi } from "../../src/shared/api";
import { errorMessage } from "../../src/shared/http";
import type { Approval, ApprovalDecision } from "../../src/shared/types";
import { radius, space, useTheme } from "../../src/theme";
import { Badge, Button, Card, EmptyState, Notice, Row, Screen, SectionTitle, Text } from "../../src/ui";

function timeAgo(iso: string) {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return s + " dtk lalu";
  if (s < 3600) return Math.round(s / 60) + " mnt lalu";
  return Math.round(s / 3600) + " jam lalu";
}

function ApprovalItem({ approval, onDecide }: { approval: Approval; onDecide: (decision: ApprovalDecision) => Promise<void> }) {
  const t = useTheme();
  const [busy, setBusy] = useState<ApprovalDecision | null>(null);
  const args = JSON.stringify(approval.args, null, 2);
  const decide = async (decision: ApprovalDecision) => {
    setBusy(decision);
    try { await onDecide(decision); } finally { setBusy(null); }
  };
  return (
    <Card>
      <Row style={{ justifyContent: "space-between" }}>
        <Text weight="600" style={{ flexShrink: 1 }} numberOfLines={1}>{approval.tool}</Text>
        <Badge label={approval.risk === "high" ? "Risiko tinggi" : "Risiko sedang"} tone={approval.risk === "high" ? "danger" : "warning"} />
      </Row>
      <Text size="xs" tone="faint">{timeAgo(approval.createdAt)}</Text>
      {approval.reason ? <Text size="sm" tone="muted">{approval.reason}</Text> : null}
      <View style={{ backgroundColor: t.surfaceHover, borderRadius: radius.md, padding: space(3), maxHeight: 220, overflow: "hidden" }}>
        <Text size="xs" tone="muted" style={{ fontFamily: "monospace" }} numberOfLines={14}>{args}</Text>
      </View>
      {approval.status === "pending" ? (
        <Row style={{ marginTop: space(1) }}>
          <View style={{ flex: 1 }}><Button title="Tolak" variant="danger" onPress={() => void decide("deny")} loading={busy === "deny"} disabled={busy !== null} /></View>
          <View style={{ flex: 1 }}><Button title="Setujui" variant="primary" onPress={() => void decide("approve")} loading={busy === "approve"} disabled={busy !== null} /></View>
        </Row>
      ) : (
        <Badge label={approval.status} />
      )}
    </Card>
  );
}

export default function ApprovalsScreen() {
  const t = useTheme();
  const { instanceId } = useSession();
  const { data, error, refreshing, refresh, reload } = useResource(() => approvalsApi.list(), [instanceId], { intervalMs: 5000 });
  const pending = (data ?? []).filter((a) => a.status === "pending");
  const history = (data ?? []).filter((a) => a.status !== "pending").slice(0, 20);

  const decide = async (approval: Approval, decision: ApprovalDecision) => {
    try {
      await approvalsApi.decide(approval.id, decision);
      await reload();
    } catch (e) {
      Alert.alert("Gagal", errorMessage(e, "Keputusan tidak terkirim."));
    }
  };

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.fgSubtle} />}>
      {error ? <Notice text={error} /> : null}
      {data && pending.length === 0 ? <EmptyState title="Tidak ada approval menunggu" body="Permintaan tool yang butuh persetujuan akan muncul di sini." /> : null}
      {pending.map((a) => <ApprovalItem key={a.id} approval={a} onDecide={(d) => decide(a, d)} />)}
      {history.length ? (
        <SectionTitle title="Riwayat" action={<Button title="Bersihkan" variant="ghost" onPress={() => Alert.alert("Bersihkan riwayat approval?", undefined, [{ text: "Batal", style: "cancel" }, { text: "Bersihkan", style: "destructive", onPress: () => void approvalsApi.clear().then(reload).catch((e) => Alert.alert("Gagal", errorMessage(e, "Gagal"))) }])} />} />
      ) : null}
      {history.map((a) => <ApprovalItem key={a.id} approval={a} onDecide={(d) => decide(a, d)} />)}
    </Screen>
  );
}
