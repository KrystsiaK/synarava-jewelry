"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { CircleDashed, Info } from "lucide-react";
import { MissionControlStatusMark } from "@/components/admin/mission-control/mission-control-status-mark";
import { ANALYTICS_NOT_CONNECTED_MESSAGE } from "@/lib/mission-control/analytics/types";
import type { MissionControlCanvasNode } from "@/lib/mission-control/canvas-model";

function MissionControlNodeHandles() {
  return (
    <>
      <Handle id="in-left" type="target" position={Position.Left} isConnectable={false} aria-hidden="true" />
      <Handle id="in-right" type="target" position={Position.Right} isConnectable={false} aria-hidden="true" />
      <Handle id="in-top" type="target" position={Position.Top} isConnectable={false} aria-hidden="true" />
      <Handle id="in-bottom" type="target" position={Position.Bottom} isConnectable={false} aria-hidden="true" />
      <Handle id="out-left" type="source" position={Position.Left} isConnectable={false} aria-hidden="true" />
      <Handle id="out-right" type="source" position={Position.Right} isConnectable={false} aria-hidden="true" />
      <Handle id="out-top" type="source" position={Position.Top} isConnectable={false} aria-hidden="true" />
      <Handle id="out-bottom" type="source" position={Position.Bottom} isConnectable={false} aria-hidden="true" />
    </>
  );
}

/**
 * Compact read-only React Flow node. Names stay at least 12px so the map is readable.
 */
export function MissionControlStatusNode({
  data,
}: NodeProps<MissionControlCanvasNode>) {
  if (data.kind !== "live") {
    return (
      <div className="mc-node mc-node--reference" data-testid={`mc-node-${data.widgetKey}`} data-kind={data.kind} data-level={data.level}>
        <MissionControlNodeHandles />
        <span className="mc-node__reference-icon">{data.kind === "info" ? <Info aria-hidden="true" /> : <CircleDashed aria-hidden="true" />}</span>
        <span className="mc-node__reference-name" title={data.label}>{data.label}</span>
      </div>
    );
  }
  return (
    <div
      className="mc-node"
      data-testid={`mc-node-${data.widgetKey}`}
      data-level={data.level}
      data-accent={data.accentColor}
      data-kind={data.kind}
    >
      <MissionControlNodeHandles />
      <div className="mc-node__live">
        <MissionControlStatusMark
          level={data.level}
          compact
          notConnected={data.message === ANALYTICS_NOT_CONNECTED_MESSAGE}
        />
        <div className="mc-node__identity">
          <h3>{data.label}</h3>
          <p className="mc-node__message" title={data.message ?? undefined}>
            {data.message || "No status message"}
          </p>
        </div>
      </div>
    </div>
  );
}
