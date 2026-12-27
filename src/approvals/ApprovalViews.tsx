/** Approval card, the global approval modal and the notification sheet. */
import { router } from "expo-router";
import { Bell, BellRing, Check, ChevronRight, ShieldAlert, ShieldCheck, ShieldX, X } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Alert, Animated, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { RNText } from "../i18n/text";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { timeAgo } from "../lib/format";
import { errorMessage } from "../shared/http";
import type { Approval, ApprovalDecision } from "../shared/types";
import { elevation, font, radius, space, useTheme } from "../theme";
import { Badge, Button, EmptyState, IconTile, ListRow, Mono, Row, Notice, SectionTitle, Text } from "../ui";
import { useApprovals } from "./ApprovalsProvider";

export const argSummary = (args: Record<string, unknown>) => {
  const text = Object.entries(args ?? {}).map(([k, v]) => `${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`).join("  ");
  return text.length > 140 ? text.slice(0, 140) + "…" : text;
};

export function useDecide() {
  const { decide } = useApprovals();
  const [busy, setBusy] = useState<{ id: string; decision: ApprovalDecision } | null>(null);
  const run = async (id: string, decision: ApprovalDecision) => {
    setBusy({ id, decision });
    try { await decide(id, decision); } catch (e) { Alert.alert("Gagal", errorMessage(e, "Keputusan tidak terkirim.")); } finally { setBusy(null); }
  };
  return { busy, run };
}

/** Full approval details with large actions (modal + approvals page). */
export function ApprovalDetail({ approval, onDone }: { approval: Approval; onDone?: () => void }) {
  const t = useTheme();
  const { busy, run } = useDecide();
  const high = approval.risk === "high";
  const decide = async (d: ApprovalDecision) => { await run(approval.id, d); onDone?.(); };
  return (
    <View style={{ gap: space(3) }}>
      <Row style={{ gap: space(3), alignItems: "flex-start" }}>
        <IconTile tone={high ? "danger" : "warning"} size={44}><ShieldAlert size={22} color={high ? t.danger : t.warning} /></IconTile>
        <View style={{ flex: 1, gap: 4 }}>
          <Text size="lg" weight="600" style={{ fontFamily: "monospace" }} numberOfLines={2}>{approval.tool}</Text>
          <Row style={{ gap: space(2) }}>
            <Badge dot label={high ? "Risiko tinggi" : "Risiko sedang"} tone={high ? "danger" : "warning"} />
            <Text size="xs" tone="faint">{timeAgo(approval.createdAt)}</Text>
          </Row>
        </View>
      </Row>
      {approval.reason ? <Text size="sm" tone="muted" style={{ lineHeight: 20 }}>{approval.reason}</Text> : null}
      <UploadSummary approval={approval} />
      <Mono text={JSON.stringify(approval.args, null, 2)} maxLines={16} />
      {approval.status === "pending" ? (
        <Row style={{ gap: space(3) }}>
          <View style={{ flex: 1 }}><Button title="Tolak" variant="danger" icon={<X size={17} color={t.danger} />} loading={busy?.decision === "deny"} disabled={!!busy} onPress={() => void decide("deny")} /></View>
          <View style={{ flex: 1 }}><Button title="Izinkan" variant="primary" icon={<Check size={17} color={t.accentFg} />} loading={busy?.decision === "approve"} disabled={!!busy} onPress={() => void decide("approve")} /></View>
        </Row>
      ) : null}
    </View>
  );
}

/** browser_upload_file sends local files to a website: say plainly which files and where. */
function UploadSummary({ approval }: { approval: Approval }) {
  if (approval.tool !== "browser_upload_file") return null;
  const paths = Array.isArray(approval.args?.paths) ? (approval.args.paths as unknown[]).filter((p): p is string => typeof p === "string") : [];
  const host = typeof approval.args?.expectedHost === "string" ? approval.args.expectedHost : "";
  return (
    <Notice
      tone="warning"
      text={`Kirim ${paths.length} file ke ${host || "situs web"}:\n${paths.map((p) => "• " + p).join("\n")}`}
    />
  );
}

/** Compact pending row with inline actions (Overview, notification sheet). */
export function PendingRow({ approval, first, onOpen }: { approval: Approval; first?: boolean; onOpen?: () => void }) {
  const t = useTheme();
  const { busy, run } = useDecide();
  const mine = busy?.id === approval.id;
  return (
    <View style={{ paddingVertical: space(3), gap: space(2.5), borderTopWidth: first ? 0 : StyleSheet.hairlineWidth, borderTopColor: t.line }}>
      <Pressable onPress={onOpen} style={{ gap: 4 }}>
        <Row style={{ gap: space(2) }}>
          <RNText numberOfLines={1} style={{ color: t.fg, fontFamily: "monospace", fontSize: font.md, flexShrink: 1 }}>{approval.tool}</RNText>
          <Badge label={approval.risk} tone={approval.risk === "high" ? "danger" : "warning"} />
          <Text size="xs" tone="faint">{timeAgo(approval.createdAt)}</Text>
        </Row>
        <RNText numberOfLines={2} style={{ color: t.fgSubtle, fontFamily: "monospace", fontSize: font.xs }}>{argSummary(approval.args)}</RNText>
      </Pressable>
      <Row style={{ gap: space(2) }}>
        <Button size="sm" title="Tolak" icon={<X size={14} color={t.fg} />} loading={mine && busy?.decision === "deny"} disabled={mine} onPress={() => void run(approval.id, "deny")} />
        <Button size="sm" title="Izinkan" variant="primary" icon={<Check size={14} color={t.accentFg} />} loading={mine && busy?.decision === "approve"} disabled={mine} onPress={() => void run(approval.id, "approve")} />
        <View style={{ flex: 1 }} />
        {onOpen ? <Pressable hitSlop={8} onPress={onOpen}><Text size="sm" tone="subtle">Detail</Text></Pressable> : null}
      </Row>
    </View>
  );
}

/** Bottom sheet shell with a slide/fade entrance. */
function Sheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: React.ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (visible) { anim.setValue(0); Animated.spring(anim, { toValue: 1, useNativeDriver: true, damping: 18, stiffness: 180 }).start(); }
  }, [visible, anim]);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "flex-end", alignItems: "center" }} onPress={onClose}>
        <Animated.View style={{ width: "100%", maxWidth: 620, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [60, 0] }) }], opacity: anim }}>
          <Pressable style={{ backgroundColor: t.surfaceRaised, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingHorizontal: space(5), paddingTop: space(2.5), paddingBottom: insets.bottom + space(5), maxHeight: 640, ...elevation(t, 2) }}>
            <View style={{ alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: t.lineStrong, marginBottom: space(4) }} />
            {children}
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

/** Pops up on any screen when a new approval request arrives. */
export function GlobalApprovalModal() {
  const t = useTheme();
  const { incoming, dismissIncoming, pending } = useApprovals();
  const current = incoming[0] ?? null;
  return (
    <Sheet visible={!!current} onClose={() => current && dismissIncoming(current.id)}>
      {current ? (
        <View style={{ gap: space(4) }}>
          <Row style={{ justifyContent: "space-between" }}>
            <Row style={{ gap: space(2) }}>
              <BellRing size={18} color={t.warning} />
              <Text weight="600">Permintaan persetujuan</Text>
            </Row>
            <Text size="xs" tone="faint">{incoming.length > 1 ? `${incoming.length} baru · ${pending.length} menunggu` : `${pending.length} menunggu`}</Text>
          </Row>
          <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ gap: space(3) }}>
            <ApprovalDetail approval={current} />
          </ScrollView>
          <Row style={{ justifyContent: "space-between" }}>
            <Button size="sm" variant="ghost" title="Nanti" onPress={() => dismissIncoming(current.id)} />
            <Button size="sm" variant="ghost" title="Lihat semua" onPress={() => { dismissIncoming(current.id); router.push("/approvals"); }} />
          </Row>
        </View>
      ) : null}
    </Sheet>
  );
}

const statusLabel: Record<string, string> = { approved: "Diizinkan", denied: "Ditolak", expired: "Kedaluwarsa", cancelled: "Dibatalkan" };

/** Bell button with badge; opens the notification sheet. */
export function NotificationBell() {
  const t = useTheme();
  const { pending, items } = useApprovals();
  const [open, setOpen] = useState(false);
  const recent = items.filter((a) => a.status !== "pending").slice(0, 5);
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityLabel={pending.length ? `Notifikasi, ${pending.length} menunggu` : "Notifikasi"} style={({ pressed }) => ({ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? t.surfaceActive : t.surfaceHover })}>
        <Bell size={18} color={t.fgMuted} />
        {pending.length ? (
          <View style={{ position: "absolute", top: -2, right: -2, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: t.danger, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: t.surface }}>
            <RNText style={{ color: "#fff", fontSize: 10, fontWeight: "700" }}>{pending.length > 99 ? "99+" : pending.length}</RNText>
          </View>
        ) : null}
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)}>
        <View style={{ gap: space(2) }}>
          <Row style={{ justifyContent: "space-between" }}>
            <View>
              <Text size="lg" weight="600">Notifikasi</Text>
              <Text size="xs" tone="subtle">{pending.length} menunggu persetujuan</Text>
            </View>
            <Pressable onPress={() => { setOpen(false); router.push("/approvals"); }} hitSlop={8}>
              <Row style={{ gap: 2 }}><Text size="sm" tone="subtle">Semua</Text><ChevronRight size={15} color={t.fgSubtle} /></Row>
            </Pressable>
          </Row>
          <ScrollView style={{ maxHeight: 480 }}>
            {pending.length === 0 && recent.length === 0 ? <EmptyState icon={<ShieldCheck size={26} color={t.success} />} title="Tidak ada notifikasi" /> : null}
            {pending.map((a, i) => <PendingRow key={a.id} approval={a} first={i === 0} onOpen={() => { setOpen(false); router.push("/approvals"); }} />)}
            {recent.length ? (
              <>
                <SectionTitle title="Terakhir" />
                {recent.map((a, i) => (
                  <ListRow key={a.id} first={i === 0}
                    icon={<IconTile tone={a.status === "approved" ? "success" : a.status === "denied" ? "danger" : "default"}>{a.status === "approved" ? <ShieldCheck size={16} color={t.success} /> : <ShieldX size={16} color={a.status === "denied" ? t.danger : t.fgSubtle} />}</IconTile>}
                    title={a.tool} subtitle={`${statusLabel[a.status] ?? a.status} · ${timeAgo(a.updatedAt)}`} />
                ))}
              </>
            ) : null}
          </ScrollView>
        </View>
      </Sheet>
    </>
  );
}
