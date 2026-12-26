import { permissionOptions } from "../shared/tool-labels";
import type { RiskLevel, ToolPermission } from "../shared/types";

export const riskTone: Record<RiskLevel, "success" | "warning" | "danger" | "info"> = { low: "success", medium: "warning", high: "danger", isolated: "info" };
export const permissionLabel = (p: ToolPermission) => permissionOptions.find((o) => o.value === p)?.label ?? p;

import type { UpstreamServerStatus } from "../shared/types";
export const upstreamTone: Record<UpstreamServerStatus, "success" | "danger" | "default" | "warning"> = { connected: "success", down: "danger", disabled: "default", error: "warning" };
