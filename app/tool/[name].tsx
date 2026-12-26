import { Stack, useLocalSearchParams } from "expo-router";
import { Switch } from "react-native";
import { PermissionEditor } from "../../src/components/PermissionEditor";
import { SudoSettings } from "../../src/components/SudoSettings";
import { useResource } from "../../src/hooks/useResource";
import { attempt } from "../../src/lib/format";
import { riskTone } from "../../src/lib/tools";
import { useSession } from "../../src/session/SessionProvider";
import { toolsApi } from "../../src/shared/api";
import { toolCategories } from "../../src/shared/tool-labels";
import { Badge, Card, ListRow, Loading, Notice, Row, Screen, Text } from "../../src/ui";

export default function ToolDetailScreen() {
  const { name } = useLocalSearchParams<{ name: string }>();
  const { instanceId } = useSession();
  const { data, error, setData } = useResource(async () => (await toolsApi.list()).find((x) => x.name === name) ?? null, [instanceId, name]);

  if (!data && !error) return <Loading />;
  return (
    <Screen>
      <Stack.Screen options={{ title: name }} />
      {error ? <Notice text={error} /> : null}
      {data ? (
        <>
          <Card>
            <Row>
              <Badge label={data.risk} tone={riskTone[data.risk]} />
              <Badge label={data.section === "read_only" ? "Read-only" : data.section === "edit_delete" ? "Edit/Delete" : "Other"} />
              <Text size="xs" tone="faint">{toolCategories.find((c) => c.id === data.category)?.label}</Text>
            </Row>
            <Text size="sm" tone="muted">{data.description}</Text>
            <Row style={{ justifyContent: "space-between" }}>
              <Text>Aktif (diekspos ke agent)</Text>
              <Switch value={data.exposed} onValueChange={(v) => void attempt(async () => setData(await toolsApi.setExposed(data.name, v)))} />
            </Row>
          </Card>
          <PermissionEditor target={data} fields={data.inputFields} onChange={async (permission, rule) => { setData(await toolsApi.setPermission(data.name, permission, rule)); }} />
          {data.name === "sudo_exec" ? <SudoSettings /> : null}
          {data.inputFields.length ? (
            <Card>
              <Text weight="600">Parameter</Text>
              {data.inputFields.map((f, i) => (
                <ListRow key={f.path} first={i === 0} title={f.path + (f.required ? " *" : "")} subtitle={[f.type, f.enum?.join(" | "), f.description].filter(Boolean).join(" · ")} />
              ))}
            </Card>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}
