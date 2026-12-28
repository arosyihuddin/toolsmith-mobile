import { Stack } from "expo-router";
import { Eraser, ShieldCheck, ShieldX } from "lucide-react-native";
import { HeaderActions } from "../src/ui/HeaderActions";
import { Alert, RefreshControl } from "react-native";
import { useState } from "react";
import { useApprovals } from "../src/approvals/ApprovalsProvider";
import { ApprovalDetail } from "../src/approvals/ApprovalViews";
import { timeAgo } from "../src/lib/format";
import { errorMessage } from "../src/shared/http";
import type { Approval } from "../src/shared/types";
import { space, useTheme } from "../src/theme";
import { Badge, Button, Card, EmptyState, IconTile, ListRow, Notice, Screen, SectionTitle, SkeletonList } from "../src/ui";

const statusLabel: Record<Approval["status"], string> = { pending: "menunggu", approved: "diizinkan", denied: "ditolak", expired: "kedaluwarsa", cancelled: "dibatalkan" };

export default function ApprovalsScreen() {
  const t = useTheme();
  const { items, pending, loaded, error, reload, clearHistory } = useApprovals();
  const [refreshing, setRefreshing] = useState(false);
  const history = items.filter((a) => a.status !== "pending").slice(0, 40);

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void reload().finally(() => setRefreshing(false)); }} tintColor={t.fgSubtle} />}>
      <Stack.Screen options={{ headerRight: () => <HeaderActions actions={[{ icon: Eraser, label: "Bersihkan riwayat", hidden: !history.length, onPress: () => Alert.alert("Bersihkan riwayat approval?", undefined, [{ text: "Batal", style: "cancel" }, { text: "Bersihkan", style: "destructive", onPress: () => void clearHistory().catch((e) => Alert.alert("Gagal", errorMessage(e, "Gagal"))) }]) }]} /> }} />
      {error ? <Notice text={error} /> : null}
      {!loaded ? <SkeletonList rows={3} /> : null}
      {loaded && pending.length === 0 ? <EmptyState icon={<ShieldCheck size={26} color={t.success} strokeWidth={1.8} />} title="Semua beres" body="Tidak ada permintaan tool yang menunggu persetujuan." /> : null}
      {pending.map((a) => <Card key={a.id} style={{ borderColor: a.risk === "high" ? t.dangerTint : t.line }}><ApprovalDetail approval={a} /></Card>)}
      {history.length ? (
        <>
          <SectionTitle title="Riwayat" />
          <Card style={{ paddingVertical: space(2) }}>
            {history.map((a, i) => (
              <ListRow key={a.id} first={i === 0}
                icon={<IconTile tone={a.status === "approved" ? "success" : a.status === "denied" ? "danger" : "default"}>{a.status === "approved" ? <ShieldCheck size={17} color={t.success} /> : <ShieldX size={17} color={a.status === "denied" ? t.danger : t.fgSubtle} />}</IconTile>}
                title={a.tool} subtitle={`${a.risk === "high" ? "Risiko tinggi" : "Risiko sedang"} · ${timeAgo(a.updatedAt)}`}
                trailing={<Badge label={statusLabel[a.status]} tone={a.status === "approved" ? "success" : a.status === "denied" ? "danger" : "default"} />} />
            ))}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
