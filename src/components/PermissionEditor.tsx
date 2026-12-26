import { useState } from "react";
import { permissionLabel } from "../lib/tools";
import type { ToolCustomRule, ToolInputField, ToolPermission } from "../shared/types";
import { Card, Segmented, Text } from "../ui";
import { CustomRuleEditor } from "./CustomRuleEditor";

type Choice = ToolPermission | "default";

interface PermissionTarget {
  permission: ToolPermission;
  permissionOverride: ToolPermission | null;
  defaultPermission?: ToolPermission | null;
  sectionPermission: ToolPermission;
  customRule: ToolCustomRule;
}

/** Per-tool permission: default (inherit) / allow / approval / block / custom rule. */
export function PermissionEditor({ target, fields, onChange }: { target: PermissionTarget; fields: ToolInputField[]; onChange: (permission: ToolPermission | null, rule?: ToolCustomRule) => Promise<void> }) {
  const [editingRule, setEditingRule] = useState(false);
  const [busy, setBusy] = useState(false);
  const current: Choice = target.permissionOverride ?? "default";
  const inherited = target.defaultPermission ?? target.sectionPermission;

  const pick = async (choice: Choice) => {
    if (choice === "custom") { setEditingRule(true); return; }
    setBusy(true);
    try { await onChange(choice === "default" ? null : choice); setEditingRule(false); } finally { setBusy(false); }
  };

  return (
    <>
      <Card>
        <Text weight="600">Izin</Text>
        <Text size="sm" tone="subtle">Berlaku sekarang: {permissionLabel(target.permission)}. Default: {permissionLabel(inherited)}.</Text>
        <Segmented<Choice>
          disabled={busy}
          value={editingRule ? "custom" : current}
          onChange={(v) => void pick(v)}
          options={[
            { value: "default", label: "Default" },
            { value: "always_allow", label: "Izinkan" },
            { value: "require_approval", label: "Persetujuan" },
            { value: "blocked", label: "Blokir" },
            { value: "custom", label: "Kustom" },
          ]}
        />
        {current === "custom" && !editingRule ? <Text size="sm" tone="accent" onPress={() => setEditingRule(true)}>Ubah rule kustom</Text> : null}
      </Card>
      {editingRule ? (
        <CustomRuleEditor
          initial={target.customRule}
          fields={fields}
          onCancel={() => setEditingRule(false)}
          onSave={async (rule) => { await onChange("custom", rule); setEditingRule(false); }}
        />
      ) : null}
    </>
  );
}
