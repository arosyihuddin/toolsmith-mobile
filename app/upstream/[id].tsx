import { Pencil, RefreshCw, Trash2 } from "lucide-react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { HeaderActions } from "../../src/ui/HeaderActions";
import { useState } from "react";
import { Alert, Pressable, RefreshControl, View } from "react-native";
import { PermissionEditor } from "../../src/components/PermissionEditor";
import { useResource } from "../../src/hooks/useResource";
import { attempt } from "../../src/lib/format";
import { permissionLabel, upstreamTone } from "../../src/lib/tools";
import { upstreamApi } from "../../src/shared/api";
import type { ToolInputField, UpstreamTool } from "../../src/shared/types";
import { space, useTheme } from "../../src/theme";
import { Badge, Button, Card, Loading, Notice, Row, Screen, Text, Switch } from "../../src/ui";

/** Flattens a JSON schema's top-level properties into rule-editor fields. */
function fieldsFromSchema(schema: Record<string, unknown>): ToolInputField[] {
  const props = (schema.properties ?? {}) as Record<string, { type?: string; enum?: string[]; description?: string }>;
  const required = new Set((schema.required as string[] | undefined) ?? []);
  return Object.entries(props).map(([path, p]) => ({
    path,
    type: (p.enum ? "enum" : ["string", "number", "integer", "boolean", "array", "object"].includes(p.type ?? "") ? p.type : "unknown") as ToolInputField["type"],
    required: required.has(path),
    description: p.description,
    enum: p.enum,
  }));
}

function UpstreamToolItem({ serverId, tool, onChange }: { serverId: string; tool: UpstreamTool; onChange: (tool: UpstreamTool) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Card>
      <Pressable onPress={() => setOpen((v) => !v)}>
        <Row style={{ justifyContent: "space-between" }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text weight="600" numberOfLines={1}>{tool.annotations?.title ?? tool.name}</Text>
            <Text size="xs" tone="subtle" numberOfLines={1}>{tool.exposedName} · {permissionLabel(tool.permission)}</Text>
          </View>
          <Switch value={tool.exposed} onValueChange={(v) => void attempt(async () => onChange(await upstreamApi.setToolExposed(serverId, tool.name, v)))} />
        </Row>
      </Pressable>
      {open ? (
        <>
          {tool.description ? <Text size="sm" tone="muted">{tool.description}</Text> : null}
          <Row>
            {tool.annotations?.readOnlyHint ? <Badge label="read-only" tone="success" /> : null}
            {tool.annotations?.destructiveHint ? <Badge label="destructive" tone="danger" /> : null}
          </Row>
          <PermissionEditor target={tool} fields={fieldsFromSchema(tool.inputSchema)} onChange={async (p, rule) => onChange(await upstreamApi.setToolPermission(serverId, tool.name, p, rule))} />
        </>
      ) : null}
    </Card>
  );
}

export default function UpstreamDetailScreen() {
  const t = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, refreshing, refresh, setData } = useResource(() => upstreamApi.get(id), [id]);
  const [busy, setBusy] = useState(false);

  if (!data && !error) return <Loading />;
  const remove = () =>
    Alert.alert("Hapus server?", `${data?.server.name} akan dihapus dari Toolsmith.`, [
      { text: "Batal", style: "cancel" },
      { text: "Hapus", style: "destructive", onPress: () => void attempt(async () => { await upstreamApi.remove(id); router.back(); }) },
    ]);

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.fgSubtle} />}>
      <Stack.Screen options={{
        title: data?.server.name ?? "Upstream",
        headerRight: data ? () => <HeaderActions actions={[
          { icon: RefreshCw, label: "Hubungkan ulang", busy, onPress: () => void attempt(async () => { setBusy(true); try { await upstreamApi.reconnect(id); await refresh(); } finally { setBusy(false); } }) },
          { icon: Pencil, label: "Ubah server", onPress: () => router.push({ pathname: "/upstream/form", params: { id } }) },
          { icon: Trash2, label: "Hapus server", tone: "danger", onPress: remove },
        ]} /> : undefined,
      }} />
      {error ? <Notice text={error} /> : null}
      {data ? (
        <>
          <Card>
            <Row><Badge label={data.server.status} tone={upstreamTone[data.server.status]} /><Text size="xs" tone="faint">{data.server.transport}</Text></Row>
            <Text size="sm" tone="muted" selectable>{data.server.transport === "stdio" ? [data.server.command, ...data.server.args].join(" ") : data.server.url}</Text>
            {data.server.lastError ? <Notice text={data.server.lastError} /> : null}
          </Card>
          <Text size="sm" tone="subtle" weight="600">Tool ({data.tools.length})</Text>
          {data.tools.map((tool) => (
            <UpstreamToolItem key={tool.name} serverId={id} tool={tool} onChange={(u) => setData((d) => (d ? { ...d, tools: d.tools.map((x) => (x.name === u.name ? u : x)) } : d))} />
          ))}
        </>
      ) : null}
    </Screen>
  );
}
