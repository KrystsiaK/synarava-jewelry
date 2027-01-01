import type { Edge, Node } from "@xyflow/react";
import type { WidgetPortManifest } from "@synarava/wiring-engine";
import type { ServiceFlowStatusRecord, ServiceNodeStatusRecord, ServiceStatusLevel } from "@/lib/mission-control/status";
import type { MissionControlEnvironment, MissionControlNodeConfig, MissionControlNodeKind, MissionControlNodeType, MissionControlWiringConfig } from "@/lib/mission-control/wiring";

export const FLOW_FRESH_MS = 5 * 60 * 1000;
export const STATUS_LEVEL_COLORS: Record<ServiceStatusLevel, string> = { ok: "#2f6f5e", warn: "#b8860b", down: "#a33b3b", unknown: "#6b7280" };
export const MISSION_CONTROL_NODE_SIZE = {
  live: { width: 236, height: 56 },
  info: { width: 236, height: 36 },
  placeholder: { width: 236, height: 36 },
} as const satisfies Record<MissionControlNodeKind, { width: number; height: number }>;
export const MISSION_CONTROL_GROUP_PADDING = 12;

export type MissionControlNodeData = {
  widgetKey: string; label: string; level: ServiceStatusLevel; message: string | null; href: string | null;
  accentColor: string; fixHint: string | null; fixPrompt: string | null; placeholder: boolean;
  kind: MissionControlNodeKind; nodeType: MissionControlNodeType; group: string;
  value: string | null; checkedAt: string | null; count?: number;
  minWidth?: number; minHeight?: number;
  onGroupResize?: (groupKey: string, width: number, height: number) => void;
};
export type MissionControlCanvasNode = Node<MissionControlNodeData>;
export type MissionControlCanvasEdge = Edge<{ busKey: string; level: ServiceStatusLevel; flow: string; crossGroup: boolean; routeY?: number }>;

type HandlePair = { sourceHandle: string; targetHandle: string };

function edgeHandles(
  source: MissionControlNodeConfig | undefined,
  target: MissionControlNodeConfig | undefined,
  groups: ReadonlyMap<string, MissionControlWiringConfig["groups"][number]>,
): HandlePair {
  if (!source || !target) return { sourceHandle: "out-right", targetHandle: "in-left" };
  if (source.group === target.group) {
    return target.position.y >= source.position.y
      ? { sourceHandle: "out-bottom", targetHandle: "in-top" }
      : { sourceHandle: "out-top", targetHandle: "in-bottom" };
  }
  const sourceGroup = groups.get(source.group);
  const targetGroup = groups.get(target.group);
  if (!sourceGroup || !targetGroup) return { sourceHandle: "out-right", targetHandle: "in-left" };
  if (targetGroup.position.x > sourceGroup.position.x) return { sourceHandle: "out-right", targetHandle: "in-left" };
  if (targetGroup.position.x < sourceGroup.position.x) return { sourceHandle: "out-left", targetHandle: "in-right" };
  return targetGroup.position.y >= sourceGroup.position.y
    ? { sourceHandle: "out-bottom", targetHandle: "in-top" }
    : { sourceHandle: "out-top", targetHandle: "in-bottom" };
}

export function statusLevelColor(level: ServiceStatusLevel): string { return STATUS_LEVEL_COLORS[level]; }
export function isFlowFresh(lastFlowAt: Date | null | undefined, nowMs = Date.now(), freshMs = FLOW_FRESH_MS): boolean {
  return Boolean(lastFlowAt && nowMs - lastFlowAt.getTime() <= freshMs);
}
export function collectWidgetKeys(config: MissionControlWiringConfig, catalog: readonly WidgetPortManifest[]): string[] {
  const keys = new Set(config.nodes.map((node) => node.widgetKey));
  for (const entry of catalog) keys.add(entry.widgetKey);
  return [...keys];
}

export type BuildCanvasGraphInput = {
  config: MissionControlWiringConfig; catalog: readonly WidgetPortManifest[];
  nodeStatuses?: readonly ServiceNodeStatusRecord[]; flowStatuses?: readonly ServiceFlowStatusRecord[];
  nowMs?: number; environment?: MissionControlEnvironment; positions?: Readonly<Record<string, { x: number; y: number }>>;
  groupSizes?: Readonly<Record<string, { width: number; height: number }>>;
};

const LEVEL_WEIGHT: Record<ServiceStatusLevel, number> = { down: 3, warn: 2, unknown: 1, ok: 0 };

function primaryValue(counters: ServiceNodeStatusRecord["counters"] | undefined): string | null {
  if (!counters || typeof counters !== "object" || Array.isArray(counters)) return null;
  const entries = Object.entries(counters).filter(
    ([key]) => key !== "analytics" && key !== "reportMarkdown" && key !== "missingEnv",
  );
  const first = entries[0]?.[1];
  return typeof first === "string" || typeof first === "number" ? String(first) : null;
}

/** Pure projection from versioned architecture config + request-time health into React Flow. */
export function buildCanvasGraph({ config, catalog, nodeStatuses = [], flowStatuses = [], nowMs = Date.now(), environment = "production", positions = {}, groupSizes = {} }: BuildCanvasGraphInput): { nodes: MissionControlCanvasNode[]; edges: MissionControlCanvasEdge[] } {
  const manifests = new Map(catalog.map((entry) => [entry.widgetKey, entry]));
  const statuses = new Map(nodeStatuses.map((row) => [row.nodeKey, row]));
  const flows = new Map(flowStatuses.map((row) => [row.busKey, row]));
  const nodeConfig = new Map(config.nodes.map((node) => [node.widgetKey, node]));
  const groupMetrics = config.groups.map((group) => {
    const children = config.nodes.filter((node) => node.group === group.key);
    const minWidth = Math.max(group.size.width, ...children.map((node) => {
      const position = positions[node.widgetKey] ?? node.position;
      return position.x + MISSION_CONTROL_NODE_SIZE[node.kind].width + MISSION_CONTROL_GROUP_PADDING;
    }));
    const minHeight = Math.max(group.size.height, ...children.map((node) => {
      const position = positions[node.widgetKey] ?? node.position;
      return position.y + MISSION_CONTROL_NODE_SIZE[node.kind].height + MISSION_CONTROL_GROUP_PADDING;
    }));
    return { group, children, minWidth, minHeight, width: Math.max(minWidth, groupSizes[group.key]?.width ?? 0), height: Math.max(minHeight, groupSizes[group.key]?.height ?? 0) };
  });
  const groupNodes: MissionControlCanvasNode[] = groupMetrics.map(({ group, children, minWidth, minHeight, width, height }) => {
    const childLevels = children.filter((node) => node.kind === "live").map((node) => statuses.get(node.widgetKey)?.level ?? "unknown");
    const worst = childLevels.sort((a, b) => LEVEL_WEIGHT[b] - LEVEL_WEIGHT[a])[0] ?? "unknown";
    const x = group.position.x + groupMetrics
      .filter((entry) => entry.group.position.y === group.position.y && entry.group.position.x < group.position.x)
      .reduce((sum, entry) => sum + Math.max(0, entry.width - entry.group.size.width), 0);
    const rowOffsets = [...new Set(groupMetrics.map((entry) => entry.group.position.y))]
      .filter((rowY) => rowY < group.position.y)
      .reduce((sum, rowY) => sum + Math.max(0, ...groupMetrics
        .filter((entry) => entry.group.position.y === rowY)
        .map((entry) => entry.height - entry.group.size.height)), 0);
    return ({
    id: `group:${group.key}`, type: "group", position: { x, y: group.position.y + rowOffsets },
    style: { width, height },
    data: { widgetKey: `group:${group.key}`, label: group.label, level: worst, message: null, href: null, accentColor: statusLevelColor(worst), fixHint: null, fixPrompt: null, placeholder: false, kind: "info", nodeType: "platform", group: group.key, value: null, checkedAt: null, count: children.length, minWidth, minHeight },
    draggable: false, connectable: false, selectable: true, zIndex: 0,
  }); });
  const serviceNodes: MissionControlCanvasNode[] = collectWidgetKeys(config, catalog).flatMap((widgetKey) => {
    const definition = nodeConfig.get(widgetKey);
    if (!definition) return [];
    const status = statuses.get(widgetKey);
    const level: ServiceStatusLevel = definition.kind === "live" ? status?.level ?? "unknown" : "unknown";
    // Prefer absolute outbound href from collector (e.g. GA Acquisition deep link).
    const statusHref = status?.href?.trim() || "";
    const envHref = definition.env[environment].href.trim();
    const href = statusHref.startsWith("http")
      ? statusHref
      : envHref || statusHref || null;
    return [{
      id: widgetKey, type: "missionControl", parentId: `group:${definition.group}`, extent: "parent" as const,
      position: positions[widgetKey] ?? definition.position,
      data: { widgetKey, label: definition.label ?? manifests.get(widgetKey)?.label ?? widgetKey, level,
        message: status?.message ?? (definition.kind === "placeholder" ? "Not built yet" : "Listed on the map only"),
        href, accentColor: statusLevelColor(level), fixHint: definition.fixHint?.trim() || null,
        fixPrompt: definition.fixPrompt?.trim() || null, placeholder: definition.kind === "placeholder",
        kind: definition.kind, nodeType: definition.type, group: definition.group,
        value: primaryValue(status?.counters), checkedAt: status?.checkedAt.toISOString() ?? null },
      style: MISSION_CONTROL_NODE_SIZE[definition.kind],
      draggable: true, connectable: false, selectable: true, zIndex: 2,
    }];
  });
  const rowTops = [...new Set(groupNodes.map((node) => node.position.y))].sort((a, b) => a - b);
  const routeY = rowTops.length > 1
    ? (Math.max(...groupNodes.filter((node) => node.position.y === rowTops[0]).map((node) => node.position.y + Number(node.style?.height ?? 0))) + rowTops[1]) / 2
    : undefined;
  const edges: MissionControlCanvasEdge[] = [];
  for (const binding of config.architectureBindings) {
    if (!binding.source) continue;
    const flowStatus = flows.get(binding.busKey);
    for (const sink of binding.sinks) {
      const handles = edgeHandles(nodeConfig.get(binding.source.widgetKey), nodeConfig.get(sink.widgetKey), new Map(config.groups.map((group) => [group.key, group])));
      const crossGroup = nodeConfig.get(binding.source.widgetKey)?.group !== nodeConfig.get(sink.widgetKey)?.group;
      edges.push({
        id: `${binding.busKey}:${binding.source.widgetKey}->${sink.widgetKey}`, source: binding.source.widgetKey, target: sink.widgetKey,
        sourceHandle: handles.sourceHandle, targetHandle: handles.targetHandle,
        type: "missionControl", zIndex: 1, animated: Boolean(flowStatus) && (binding.flow === "continuous" || isFlowFresh(flowStatus?.lastFlowAt, nowMs)),
        markerEnd: { type: "arrowclosed", width: 14, height: 14 }, selectable: false, focusable: false,
        data: { busKey: binding.busKey, level: flowStatus?.level ?? "unknown", flow: binding.flow, crossGroup, routeY: crossGroup ? routeY : undefined },
      });
    }
  }
  return { nodes: [...groupNodes, ...serviceNodes], edges };
}
