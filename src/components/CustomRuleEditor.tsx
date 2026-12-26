/** Mobile version of the console's CustomRuleBuilder (same rule shape and validation). */
import { Plus, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import type { ToolCustomRule, ToolCustomRuleAction, ToolCustomRuleCondition, ToolCustomRuleOperator, ToolInputField } from "../shared/types";
import { space, useTheme } from "../theme";
import { Button, Card, Field, Notice, Row, Text } from "../ui";
import { Picker } from "../ui/Picker";

const operators: { value: ToolCustomRuleOperator; label: string }[] = [
  { value: "equals", label: "sama dengan" },
  { value: "not_equals", label: "tidak sama dengan" },
  { value: "contains", label: "mengandung" },
  { value: "not_contains", label: "tidak mengandung" },
  { value: "starts_with", label: "diawali" },
  { value: "ends_with", label: "diakhiri" },
  { value: "greater_than", label: "lebih besar dari" },
  { value: "less_than", label: "lebih kecil dari" },
  { value: "in", label: "termasuk daftar" },
  { value: "not_in", label: "tidak termasuk daftar" },
  { value: "exists", label: "tersedia" },
  { value: "not_exists", label: "tidak tersedia" },
];
const actions: { value: ToolCustomRuleAction; label: string }[] = [
  { value: "allow", label: "Izinkan" },
  { value: "require_approval", label: "Minta persetujuan" },
  { value: "block", label: "Blokir" },
];

const titleCase = (path: string) => path.split(".").map((p) => p.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toLocaleUpperCase())).join(" › ");

export function defaultRule(): ToolCustomRule {
  return { version: 1, match: "all", conditions: [{ field: "tool.risk", operator: "equals", value: "high" }], action: "require_approval", fallbackAction: "allow" };
}

export function CustomRuleEditor({ initial, fields, onSave, onCancel }: { initial: ToolCustomRule; fields: ToolInputField[]; onSave: (rule: ToolCustomRule) => Promise<void>; onCancel?: () => void }) {
  const t = useTheme();
  const [draft, setDraft] = useState<ToolCustomRule>(() => ({ ...initial, conditions: initial.conditions.length ? initial.conditions.map((c) => ({ ...c })) : defaultRule().conditions }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fieldOptions = [
    { value: "tool.name", label: "Nama tool" },
    { value: "tool.risk", label: "Level risiko" },
    ...fields.map((f) => ({ value: "args." + f.path, label: titleCase(f.path) })),
  ];
  const fieldFor = (path: string) => fields.find((f) => "args." + f.path === path);
  const operatorsFor = (path: string) => {
    const field = fieldFor(path);
    const allowed: ToolCustomRuleOperator[] = field?.type === "number" || field?.type === "integer"
      ? ["equals", "not_equals", "greater_than", "less_than", "in", "not_in", "exists", "not_exists"]
      : field?.type === "boolean"
        ? ["equals", "not_equals", "exists", "not_exists"]
        : field?.type === "object" || field?.type === "array"
          ? ["exists", "not_exists", "equals", "not_equals"]
          : ["equals", "not_equals", "contains", "not_contains", "starts_with", "ends_with", "in", "not_in", "exists", "not_exists"];
    return operators.filter((o) => allowed.includes(o.value));
  };
  const update = (index: number, patch: Partial<ToolCustomRuleCondition>) =>
    setDraft((d) => ({ ...d, conditions: d.conditions.map((c, i) => (i === index ? { ...c, ...patch } : c)) }));
  const changeField = (index: number, path: string) => {
    const available = operatorsFor(path);
    const current = draft.conditions[index];
    const operator = available.some((o) => o.value === current.operator) ? current.operator : (available[0]?.value ?? "equals");
    const field = fieldFor(path);
    update(index, { field: path, operator, value: field?.type === "boolean" ? "true" : field?.enum?.[0] ?? "" });
  };
  const canSave = draft.conditions.every((c) =>
    (c.field === "tool.name" || c.field === "tool.risk" || (c.field.startsWith("args.") && c.field.length > 5)) &&
    (["exists", "not_exists"].includes(c.operator) || (c.value ?? "").trim() !== ""));

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSave({ ...draft, conditions: draft.conditions.map((c) => (["exists", "not_exists"].includes(c.operator) ? { field: c.field, operator: c.operator } : { ...c, value: (c.value ?? "").trim() })) });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menyimpan rule.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <Text weight="600">Rule kustom</Text>
      <Picker label="Jika" value={draft.match} options={[{ value: "all", label: "Semua kondisi (AND)" }, { value: "any", label: "Salah satu kondisi (OR)" }]} onChange={(v) => setDraft((d) => ({ ...d, match: v }))} />
      {draft.conditions.map((c, i) => {
        const field = fieldFor(c.field);
        const needsValue = !["exists", "not_exists"].includes(c.operator);
        return (
          <View key={i} style={{ gap: space(2), padding: space(3), borderRadius: 8, backgroundColor: t.surfaceHover }}>
            <Row style={{ justifyContent: "space-between" }}>
              <Text size="xs" tone="subtle">Kondisi {i + 1}</Text>
              {draft.conditions.length > 1 ? (
                <Pressable hitSlop={10} onPress={() => setDraft((d) => ({ ...d, conditions: d.conditions.filter((_, j) => j !== i) }))}><Trash2 size={16} color={t.fgSubtle} /></Pressable>
              ) : null}
            </Row>
            <Picker value={c.field} options={fieldOptions} onChange={(v) => changeField(i, v)} />
            <Picker value={c.operator} options={operatorsFor(c.field)} onChange={(v) => update(i, { operator: v })} />
            {needsValue ? (
              c.field === "tool.risk" ? (
                <Picker value={c.value ?? "high"} options={["low", "medium", "high", "isolated"].map((v) => ({ value: v, label: v }))} onChange={(v) => update(i, { value: v })} />
              ) : field?.type === "boolean" ? (
                <Picker value={c.value ?? "true"} options={[{ value: "true", label: "true" }, { value: "false", label: "false" }]} onChange={(v) => update(i, { value: v })} />
              ) : field?.enum?.length && !["in", "not_in"].includes(c.operator) ? (
                <Picker value={c.value ?? field.enum[0]} options={field.enum.map((v) => ({ value: v, label: v }))} onChange={(v) => update(i, { value: v })} />
              ) : (
                <Field label="Nilai" value={c.value ?? ""} onChangeText={(v) => update(i, { value: v })} placeholder={["in", "not_in"].includes(c.operator) ? "a, b, c" : ""} />
              )
            ) : null}
          </View>
        );
      })}
      <Button title="Tambah kondisi" variant="ghost" icon={<Plus size={16} color={t.fgMuted} />} onPress={() => setDraft((d) => ({ ...d, conditions: [...d.conditions, { field: "tool.risk", operator: "equals", value: "high" }] }))} />
      <Picker label="Maka" value={draft.action} options={actions} onChange={(v) => setDraft((d) => ({ ...d, action: v }))} />
      <Picker label="Jika tidak cocok" value={draft.fallbackAction} options={actions} onChange={(v) => setDraft((d) => ({ ...d, fallbackAction: v }))} />
      {error ? <Notice text={error} /> : null}
      <Row>
        {onCancel ? <View style={{ flex: 1 }}><Button title="Batal" onPress={onCancel} /></View> : null}
        <View style={{ flex: 1 }}><Button title="Simpan rule" variant="primary" onPress={save} loading={busy} disabled={!canSave} /></View>
      </Row>
    </Card>
  );
}
