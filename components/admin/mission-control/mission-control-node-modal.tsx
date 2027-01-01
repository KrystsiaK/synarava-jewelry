"use client";

import { MissionControlNodePanel } from "@/components/admin/mission-control/mission-control-node-panel";
import type { ServiceNodeStatusRecord } from "@/lib/mission-control/status";
import type {
  MissionControlEnvironment,
  MissionControlNodeConfig,
  MissionControlWiringConfig,
} from "@/lib/mission-control/wiring";

type Props = {
  node: MissionControlNodeConfig | null;
  status?: ServiceNodeStatusRecord;
  nodeStatuses?: readonly ServiceNodeStatusRecord[];
  config: MissionControlWiringConfig;
  environment: MissionControlEnvironment;
  liveEnvironment: MissionControlEnvironment;
  onClose: () => void;
  onSelectNode: (widgetKey: string) => void;
};

/** Compatibility alias: the shared panel is the only inspector. */
export function MissionControlNodeModal({
  nodeStatuses = [],
  status,
  ...props
}: Props) {
  return (
    <MissionControlNodePanel
      {...props}
      status={status}
      nodeStatuses={status ? [status, ...nodeStatuses] : nodeStatuses}
    />
  );
}
