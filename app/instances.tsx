import { router } from "expo-router";
import { Check, Pencil, Plus, Trash2 } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { useSession, type Instance } from "../src/session/SessionProvider";
import { request } from "../src/shared/http";
import { storage } from "../src/session/storage";
import { space, useTheme } from "../src/theme";
import { Badge, Button, Card, Row, Screen, Text } from "../src/ui";

type Health = "checking" | "online" | "offline" | "unauthorized";

function useHealth(instance: Instance) {
  const [health, setHealth] = useState<Health>("checking");
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const credential = (await storage.getCredential(instance.id)) ?? "";
      try {
        await request("/api/dashboard", {}, { baseUrl: instance.baseUrl, credential });
        if (!cancelled) setHealth("online");
      } catch (e) {
        if (!cancelled) setHealth((e as { status?: number }).status === 401 ? "unauthorized" : "offline");
      }
    })();
    return () => { cancelled = true; };
  }, [instance.id, instance.baseUrl]);
  return health;
}

const healthBadge: Record<Health, { label: string; tone: "default" | "success" | "danger" | "warning" }> = {
  checking: { label: "memeriksa…", tone: "default" },
  online: { label: "online", tone: "success" },
  offline: { label: "tidak terjangkau", tone: "danger" },
  unauthorized: { label: "token ditolak", tone: "warning" },
};

function InstanceRow({ instance }: { instance: Instance }) {
  const t = useTheme();
  const { instanceId, selectInstance, removeInstance } = useSession();
  const health = useHealth(instance);
  const confirmRemove = () =>
    Alert.alert("Hapus instance?", `${instance.name} dan tokennya akan dihapus dari perangkat ini.`, [
      { text: "Batal", style: "cancel" },
      { text: "Hapus", style: "destructive", onPress: () => void removeInstance(instance.id) },
    ]);
  return (
    <Pressable onPress={() => { void selectInstance(instance.id); router.back(); }}>
      <Card>
        <Row style={{ justifyContent: "space-between" }}>
          <Row style={{ flexShrink: 1 }}>
            {instance.id === instanceId ? <Check size={18} color={t.accent} /> : null}
            <Text weight="600" numberOfLines={1}>{instance.name}</Text>
          </Row>
          <Row style={{ gap: space(4) }}>
            <Pressable hitSlop={10} onPress={() => router.push({ pathname: "/instance-form", params: { id: instance.id } })}><Pencil size={18} color={t.fgSubtle} /></Pressable>
            <Pressable hitSlop={10} onPress={confirmRemove}><Trash2 size={18} color={t.fgSubtle} /></Pressable>
          </Row>
        </Row>
        <Text size="sm" tone="subtle" numberOfLines={1}>{instance.baseUrl}</Text>
        <Badge label={healthBadge[health].label} tone={healthBadge[health].tone} />
      </Card>
    </Pressable>
  );
}

export default function InstancesScreen() {
  const t = useTheme();
  const { instances } = useSession();
  return (
    <Screen>
      {instances.map((instance) => <InstanceRow key={instance.id} instance={instance} />)}
      <View style={{ marginTop: space(2) }}>
        <Button title="Tambah instance" icon={<Plus size={18} color={t.fg} />} onPress={() => router.push("/instance-form")} />
      </View>
    </Screen>
  );
}
