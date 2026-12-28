/** Firewall status and rules, and SSL certificates (console pages/ServerSecurity.svelte). Read-only. */
import { router } from "expo-router";
import { FileKey2, ShieldOff } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { RefreshControl, View } from "react-native";
import { StatusDot } from "../../src/components/server/StatusDot";
import { serverError } from "../../src/lib/server";
import { useSession } from "../../src/session/SessionProvider";
import { serverApi, type CertificateInfo, type FirewallStatus } from "../../src/shared/server";
import { fonts, space, useTheme } from "../../src/theme";
import { Button, Card, EmptyState, Mono, Notice, Row, Screen, Skeleton, Text } from "../../src/ui";

const TOOL: Record<string, string> = { ufw: "UFW", firewalld: "firewalld", nftables: "nftables", iptables: "iptables" };
function daysText(days: number | undefined) {
  if (days === undefined) return "—";
  if (days < 0) return `kedaluwarsa ${-days} hari lalu`;
  if (days === 0) return "kedaluwarsa hari ini";
  return `${days} hari lagi`;
}

export default function SecurityScreen() {
  const t = useTheme();
  const { instanceId } = useSession();
  const [firewall, setFirewall] = useState<FirewallStatus | null>(null);
  const [firewallError, setFirewallError] = useState("");
  const [reading, setReading] = useState(false);
  const [certs, setCerts] = useState<CertificateInfo[] | null>(null);
  const [leReadable, setLeReadable] = useState(true);
  const [certError, setCertError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const loadFirewall = useCallback(async (withRules = false) => {
    if (withRules) setReading(true);
    try { setFirewall(await serverApi.firewall(withRules)); setFirewallError(""); }
    catch (e) { setFirewallError(serverError(e, "Status firewall tidak bisa dibaca")); }
    finally { setReading(false); }
  }, []);
  const loadCerts = useCallback(async () => {
    try { const r = await serverApi.certificates(); setCerts(r.certificates); setLeReadable(r.letsencryptReadable); setCertError(""); }
    catch (e) { setCertError(serverError(e, "Sertifikat tidak bisa dibaca")); setCerts([]); }
  }, []);
  useEffect(() => { setFirewall(null); setCerts(null); void loadFirewall(); void loadCerts(); }, [instanceId, loadFirewall, loadCerts]);

  const active = firewall?.tool ? (firewall.read ? firewall.active : firewall.serviceActive) : undefined;
  const statusText = !firewall?.tool ? "" : active === undefined ? "Status belum diketahui" : active ? "Aktif" : "Tidak aktif";
  const actionColor = (a: string) => (/DENY|REJECT/i.test(a) ? t.danger : /LIMIT/i.test(a) ? t.warning : t.fgMuted);
  const daysColor = (d: number | undefined) => (d === undefined ? t.fgFaint : d < 0 ? t.danger : d < 14 ? t.warning : t.fgMuted);
  const refresh = () => { setRefreshing(true); void Promise.all([loadFirewall(firewall?.read ?? false), loadCerts()]).finally(() => setRefreshing(false)); };
  const sudo = () => router.push({ pathname: "/tool/[name]", params: { name: "sudo_exec" } });

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.fgSubtle} />}>
      <Text weight="600">Firewall</Text>
      <Text size="xs" tone="subtle">Aturan firewall dibaca apa adanya, tidak diubah dari sini.</Text>
      {firewallError ? <Notice text={firewallError} /> : null}
      {!firewall && !firewallError ? <Card><Skeleton height={14} width="60%" /></Card> : null}
      {firewall && !firewall.tool ? <EmptyState icon={<ShieldOff size={28} color={t.fgFaint} />} title="Tidak ada firewall yang terpasang" body="UFW, firewalld, nftables dan iptables tidak ditemukan di server ini." /> : null}
      {firewall?.tool ? (
        <Card style={{ gap: space(3) }}>
          <Row>
            <StatusDot tone={active ? "success" : active === false ? "danger" : "muted"} />
            <Text weight="500" style={{ flex: 1 }}>{TOOL[firewall.tool] ?? firewall.tool} · {statusText}</Text>
          </Row>
          {firewall.installed.length > 1 ? <Text size="xs" tone="faint">Juga terpasang: {firewall.installed.filter((x) => x !== firewall.tool).map((x) => TOOL[x] ?? x).join(", ")}</Text> : null}
          {firewall.needsSudo ? (
            <>
              <Text size="xs" tone="subtle">Butuh password sudo untuk membaca aturan.</Text>
              <Button title="Atur password sudo" size="sm" onPress={sudo} />
            </>
          ) : !firewall.read ? <Button title="Baca aturan" size="sm" loading={reading} onPress={() => void loadFirewall(true)} /> : null}
          {firewall.error ? <Notice text={firewall.error} /> : null}
          {firewall.read && firewall.defaults ? <Text size="sm" tone="muted"><Text size="sm" tone="subtle">Bawaan: </Text>{firewall.defaults}</Text> : null}
          {firewall.read && firewall.rules ? (
            firewall.rules.length === 0 ? <Text size="sm" tone="subtle">Belum ada aturan. Hanya kebijakan bawaan yang berlaku.</Text> : (
              <View>
                {firewall.rules.map((r, i) => (
                  <View key={i} style={{ paddingVertical: space(2), gap: 2, borderTopWidth: 0.5, borderTopColor: t.line }}>
                    <Row>
                      <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.mono, fontSize: 12 }}>{r.to}{r.v6 ? " (v6)" : ""}</Text>
                      <Text size="xs" weight="600" style={{ color: actionColor(r.action) }}>{r.action}</Text>
                    </Row>
                    <Text size="xs" tone="subtle" style={{ fontFamily: fonts.mono }}>dari {r.from}</Text>
                    {r.comment ? <Text size="xs" tone="faint">{r.comment}</Text> : null}
                  </View>
                ))}
              </View>
            )
          ) : firewall.read && firewall.raw !== undefined ? <Mono text={firewall.raw || "(kosong)"} maxLines={80} /> : null}
        </Card>
      ) : null}

      <Text weight="600">Sertifikat SSL</Text>
      <Text size="xs" tone="subtle">Sertifikat yang dipakai situs nginx dan yang ada di Let's Encrypt, diurutkan dari yang paling cepat kedaluwarsa.</Text>
      {certError ? <Notice text={certError} /> : null}
      {!leReadable ? <Notice tone="warning" text="Folder /etc/letsencrypt tidak bisa dibaca oleh user Toolsmith. Sertifikat di sana tidak ikut terdaftar." /> : null}
      {certs === null ? <Card><Skeleton height={14} width="60%" /></Card> : null}
      {certs && certs.length === 0 && !certError ? <EmptyState icon={<FileKey2 size={28} color={t.fgFaint} />} title="Belum ada sertifikat" body="Tidak ada situs nginx yang memakai SSL, dan tidak ada sertifikat Let's Encrypt." /> : null}
      {certs?.length ? (
        <Card style={{ gap: 0 }}>
          {certs.map((c, i) => (
            <View key={c.path} style={{ paddingVertical: space(2.5), gap: 2, borderTopWidth: i ? 0.5 : 0, borderTopColor: t.line }}>
              <Row style={{ alignItems: "flex-start" }}>
                <Text size="sm" weight="500" numberOfLines={1} style={{ flex: 1 }}>
                  {c.names[0] ?? c.subject ?? c.sites[0] ?? c.path}{c.names.length > 1 ? <Text size="xs" tone="faint">, +{c.names.length - 1} nama</Text> : null}
                </Text>
                <Text size="sm" style={{ color: daysColor(c.daysLeft) }}>{daysText(c.daysLeft)}</Text>
              </Row>
              <Text size="xs" tone="faint" numberOfLines={1} style={{ fontFamily: fonts.mono }}>{c.path}</Text>
              <Text size="xs" tone="faint">{[c.issuer, c.validTo ? new Date(c.validTo).toLocaleString("id-ID") : ""].filter(Boolean).join(", ")}</Text>
              {c.error ? <Text size="xs" style={{ color: t.danger }}>{c.error}</Text> : null}
            </View>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}
