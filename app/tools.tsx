import { router } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { useMemo, useState } from "react";
import { RefreshControl, View } from "react-native";
import { useResource } from "../src/hooks/useResource";
import { attempt } from "../src/lib/format";
import { permissionLabel, riskTone } from "../src/lib/tools";
import { useSession } from "../src/session/SessionProvider";
import { toolsApi } from "../src/shared/api";
import { permissionOptions, toolCategories, toolPermissionSections } from "../src/shared/tool-labels";
import type { RiskLevel, Tool, ToolPermission } from "../src/shared/types";
import { space, useTheme } from "../src/theme";
import { Badge, Card, EmptyState, ListRow, Notice, Row, Screen, SearchField, Segmented, Text, SkeletonList, Switch } from "../src/ui";
import { Picker } from "../src/ui/Picker";


type View_ = "tools" | "sections";

export default function ToolsScreen() {
  const t = useTheme();
  const { instanceId } = useSession();
  const [query, setQuery] = useState("");
  const [risk, setRisk] = useState<"all" | RiskLevel>("all");
  const [mode, setMode] = useState<View_>("tools");
  const { data, error, loading, refreshing, refresh, setData } = useResource(() => toolsApi.list(), [instanceId]);

  /** A whole category on or off; older runtimes without bulk exposure get one request per tool. */
  async function setAllExposed(names: string[], exposed: boolean): Promise<Tool[]> {
    try {
      return await toolsApi.setBulkExposed(names, exposed);
    } catch (e) {
      if ((e as { status?: number }).status !== 400) throw e;
      let list = data ?? [];
      for (const name of names) {
        const updated = await toolsApi.setExposed(name, exposed);
        list = list.map((x) => (x.name === name ? updated : x));
      }
      return list;
    }
  }
  const replace = (tool: Tool) => setData((list) => (list ?? []).map((x) => (x.name === tool.name ? tool : x)));
  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (data ?? []).filter((x) => (risk === "all" || x.risk === risk) && (!q || x.name.toLowerCase().includes(q) || x.description.toLowerCase().includes(q)));
    return toolCategories.map((c) => ({ category: c, tools: list.filter((x) => x.category === c.id) })).filter((g) => g.tools.length);
  }, [data, query, risk]);

  const sectionPermission = (id: Tool["section"]) => (data ?? []).find((x) => x.section === id)?.sectionPermission ?? "require_approval";

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.fgSubtle} />}>
      <Segmented options={[{ value: "tools", label: "Tool" }, { value: "sections", label: "Kebijakan default" }]} value={mode} onChange={setMode} />
      {error ? <Notice text={error} /> : null}
      {mode === "sections" ? (
        loading && !data ? <SkeletonList /> : toolPermissionSections.map((s) => (
          <Card key={s.id}>
            <Text weight="600">{s.label}</Text>
            <Text size="sm" tone="subtle">{s.description}</Text>
            <Picker
              value={sectionPermission(s.id)}
              options={permissionOptions.filter((o) => o.value !== "custom") as { value: ToolPermission; label: string }[]}
              onChange={(p) => void attempt(async () => { const r = await toolsApi.setSectionPermission(s.id, p); setData(r.tools); })}
            />
          </Card>
        ))
      ) : (
        <>
          <SearchField value={query} onChangeText={setQuery} placeholder="Cari tool…" />
          <Segmented options={[{ value: "all", label: "Semua" }, { value: "low", label: "Low" }, { value: "medium", label: "Medium" }, { value: "high", label: "High" }, { value: "isolated", label: "Isolated" }]} value={risk} onChange={setRisk} />
          {loading && !data ? <SkeletonList /> : null}
          {data && grouped.length === 0 ? <EmptyState title="Tidak ada tool" /> : null}
          {grouped.map(({ category, tools }) => (
            <Card key={category.id}>
              <Row style={{ justifyContent: "space-between" }}>
                <Text weight="600" style={{ flexShrink: 1 }}>{category.label}</Text>
                {(() => {
                  // The whole category, not only the tools the search shows.
                  const every = (data ?? []).filter((x) => x.category === category.id);
                  const on = every.filter((x) => x.exposed).length;
                  return (
                    <Row style={{ gap: space(2) }}>
                      <Text size="xs" tone="faint">{on}/{every.length} aktif</Text>
                      <Switch
                        value={on === every.length}
                        accessibilityLabel={(on === every.length ? "Matikan semua tool " : "Aktifkan semua tool ") + category.label}
                        onValueChange={() => void attempt(async () => setData(await setAllExposed(every.map((x) => x.name), on < every.length)))}
                      />
                    </Row>
                  );
                })()}
              </Row>
              {tools.map((tool, i) => (
                <ListRow
                  key={tool.name}
                  first={i === 0}
                  title={tool.name}
                  subtitle={tool.alwaysAsk && tool.permission !== "blocked" ? "Selalu minta persetujuan" : `${permissionLabel(tool.permission)}${tool.permissionOverride ? "" : " (default)"}`}
                  onPress={() => router.push({ pathname: "/tool/[name]", params: { name: tool.name } })}
                  trailing={
                    <View style={{ flexDirection: "row", alignItems: "center", gap: space(2) }}>
                      <Badge label={tool.risk} tone={riskTone[tool.risk]} />
                      <Switch value={tool.exposed} onValueChange={(v) => void attempt(async () => replace(await toolsApi.setExposed(tool.name, v)))} />
                      <ChevronRight size={16} color={t.fgFaint} />
                    </View>
                  }
                />
              ))}
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}
