"use client";
/* eslint-disable no-restricted-syntax -- MC hub focus <select> is canvas chrome, not a form field; migrate with hub redesign */

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Clock3, Expand, Focus, Maximize2, Minimize2, RotateCcw, ShieldAlert } from "lucide-react";
import type { WidgetPortManifest } from "@synarava/wiring-engine";
import { MissionControlCanvas } from "@/components/admin/mission-control/mission-control-canvas";
import { MissionControlNodePanel } from "@/components/admin/mission-control/mission-control-node-panel";
import { MissionControlStatusMark } from "@/components/admin/mission-control/mission-control-status-mark";
import { MISSION_CONTROL_NODE_CATALOG } from "@/lib/mission-control/node-catalog";
import {
  buildStatusBoard,
  checkedAgoLabel,
  type StatusGroupId,
} from "@/lib/mission-control/status-board";
import type {
  ServiceFlowStatusRecord,
  ServiceNodeStatusRecord,
} from "@/lib/mission-control/status";
import { getMissionControlWiringConfig } from "@/lib/mission-control/wiring";
import type { MissionControlWiringConfig } from "@/lib/mission-control/wiring";
import type { MissionControlEnvironment } from "@/lib/mission-control/wiring";

/**
 * Kept so DEAD-006 still finds the alias. The live hub no longer shows a DEMO banner.
 */
export const MISSION_CONTROL_PLACEHOLDER_NOTICE =
  "Placeholder nodes still use demo data. Live: site-health, shopify-sync, orders.";

/** @deprecated Use MISSION_CONTROL_PLACEHOLDER_NOTICE */
export const MISSION_CONTROL_FIXTURE_NOTICE = MISSION_CONTROL_PLACEHOLDER_NOTICE;

export const COLLECTOR_STALE_MS = 15 * 60 * 1000;

export type MissionControlHubProps = {
  nodeStatuses: readonly ServiceNodeStatusRecord[];
  flowStatuses: readonly ServiceFlowStatusRecord[];
  nowMs: number;
  collectorCheckedAt?: Date | null;
  showPlaceholderNotice?: boolean;
  placeholderNodeKeys?: readonly string[];
  config?: MissionControlWiringConfig;
  catalog?: readonly WidgetPortManifest[];
  liveEnvironment?: MissionControlEnvironment;
};

const GROUP_LABEL: Record<StatusGroupId, string> = {
  broken: "Broken",
  setup: "Set up",
  working: "Working",
  unmeasured: "Not measured",
};

type HubTab = "status" | "map";

export function MissionControlHub({
  nodeStatuses,
  flowStatuses,
  nowMs,
  collectorCheckedAt = null,
  config = getMissionControlWiringConfig(),
  catalog = MISSION_CONTROL_NODE_CATALOG,
  liveEnvironment = "staging",
}: MissionControlHubProps) {
  const [environment, setEnvironment] = useState<MissionControlEnvironment>(liveEnvironment);
  const [tab, setTab] = useState<HubTab>("status");
  const [statusSelectedKey, setStatusSelectedKey] = useState<string | null>(null);
  const [mapSelectedKey, setMapSelectedKey] = useState<string | null>(null);
  const [unmeasuredOpen, setUnmeasuredOpen] = useState(false);
  const [resetNonce, setResetNonce] = useState(0);
  const [fitNonce, setFitNonce] = useState(0);
  const [focusNodeKey, setFocusNodeKey] = useState("");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const workspaceRef = useRef<HTMLElement>(null);

  const collectorStale =
    !collectorCheckedAt || nowMs - collectorCheckedAt.getTime() > COLLECTOR_STALE_MS;
  const board = useMemo(
    () =>
      buildStatusBoard({
        config,
        nodeStatuses,
        collectorStale,
        collectorCheckedAt,
      }),
    [config, nodeStatuses, collectorStale, collectorCheckedAt],
  );
  const statusKey = statusSelectedKey ?? board.defaultSelectedKey;
  const activeKey = tab === "status" ? statusKey : mapSelectedKey;
  const selectedNode = config.nodes.find((node) => node.widgetKey === activeKey) ?? null;
  const selectedStatus = nodeStatuses.find((status) => status.nodeKey === activeKey);

  useEffect(() => {
    const handleFullscreen = () =>
      setIsFullscreen(document.fullscreenElement === workspaceRef.current);
    document.addEventListener("fullscreenchange", handleFullscreen);
    return () => document.removeEventListener("fullscreenchange", handleFullscreen);
  }, []);

  function changeEnvironment(next: MissionControlEnvironment) {
    setEnvironment(next);
    setFitNonce((value) => value + 1);
  }

  function focusNode() {
    if (!focusNodeKey) return;
    setMapSelectedKey(focusNodeKey);
  }

  async function toggleFullscreen() {
    if (!workspaceRef.current) return;
    if (document.fullscreenElement) await document.exitFullscreen();
    else await workspaceRef.current.requestFullscreen();
  }

  const envLabel = liveEnvironment === "production" ? "Production" : "Staging";

  return (
    <main className="mc-hub adm-glass adm-glass--page" ref={workspaceRef} data-tab={tab}>
      <header className="mc-toolbar">
        <div className="mc-toolbar__identity">
          <h1>Mission Control</h1>
          <p>
            {envLabel} · {checkedAgoLabel(collectorCheckedAt, nowMs)}
          </p>
        </div>
        <div className="mc-toolbar__actions">
          <div className="mc-environment-switch" role="group" aria-label="Mission Control views">
            {(["status", "map"] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={tab === option}
                onClick={() => setTab(option)}
              >
                {option === "status" ? "Status" : "Map"}
              </button>
            ))}
          </div>
          <div className="mc-environment-switch" role="group" aria-label="Architecture environment">
            {(["production", "staging"] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={environment === option}
                onClick={() => changeEnvironment(option)}
              >
                {option === "production" ? "Prod" : "Staging"}
              </button>
            ))}
          </div>
        </div>
      </header>

      {collectorStale ? (
        <div className="mc-collector" data-stale="true" data-testid="mc-collector-stale" role="status">
          <ShieldAlert aria-hidden="true" />
          <div>
            <span>Collector looks stale</span>
            <p>
              {collectorCheckedAt
                ? "Collector heartbeat is stale or missing — do not treat this page as an all-clear."
                : "Collector heartbeat is stale or missing — do not treat this page as an all-clear."}
            </p>
          </div>
        </div>
      ) : (
        <div className="mc-collector" data-stale="false" data-testid="mc-collector-fresh">
          <Clock3 aria-hidden="true" />
          <span>Collector checked</span>
        </div>
      )}

      {tab === "status" ? (
        <div className="mc-status-layout">
          <section className="mc-summary-card" aria-label="System status summary">
            <MissionControlStatusMark
              compact
              level={board.groups.broken.length ? "down" : collectorStale ? "unknown" : board.groups.setup.length ? "warn" : "ok"}
            />
            <div>
              <h2>{board.summaryTitle}</h2>
              <p>{board.summaryDetail}</p>
            </div>
          </section>
          <div className="mc-status-split">
            <nav className="mc-status-list" aria-label="Service status" data-testid="mc-status-list">
              {(["broken", "setup", "working", "unmeasured"] as const).map((group) => {
                const rows = board.groups[group];
                if (rows.length === 0) return null;
                const collapsed = group === "unmeasured" && !unmeasuredOpen;
                return (
                  <section key={group} className="mc-status-group" data-group={group}>
                    <header>
                      {group === "unmeasured" ? (
                        <button
                          type="button"
                          className="mc-status-group__toggle"
                          onClick={() => setUnmeasuredOpen((value) => !value)}
                          aria-expanded={unmeasuredOpen}
                        >
                          <h3>{GROUP_LABEL[group]}</h3>
                          <span>{rows.length}</span>
                          <ChevronDown aria-hidden="true" />
                        </button>
                      ) : (
                        <>
                          <h3>{GROUP_LABEL[group]}</h3>
                          <span>{rows.length}</span>
                        </>
                      )}
                    </header>
                    {collapsed ? null : (
                      <ul>
                        {rows.map((row) => (
                          <li key={row.widgetKey}>
                            <button
                              type="button"
                              data-testid={`mc-status-row-${row.widgetKey}`}
                              aria-current={statusKey === row.widgetKey ? "true" : undefined}
                              onClick={() => setStatusSelectedKey(row.widgetKey)}
                            >
                              <strong>{row.label}</strong>
                              <span>{row.line}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                );
              })}
            </nav>
            <MissionControlNodePanel
              node={selectedNode}
              status={selectedStatus}
              nodeStatuses={nodeStatuses}
              config={config}
              environment={environment}
              liveEnvironment={liveEnvironment}
              onSelectNode={setStatusSelectedKey}
            />
          </div>
        </div>
      ) : (
        <div className="mc-map-layout">
          <div className="mc-map-tools">
            <label className="mc-node-search">
              <span className="sr-only">Focus node</span>
              <Focus aria-hidden="true" />
              <select value={focusNodeKey} onChange={(event) => setFocusNodeKey(event.target.value)}>
                <option value="">Find node…</option>
                {config.nodes.map((node) => (
                  <option key={node.widgetKey} value={node.widgetKey}>
                    {node.label}
                  </option>
                ))}
              </select>
            </label>
            <button className="mc-tool-button" type="button" onClick={focusNode} disabled={!focusNodeKey}>
              Focus
            </button>
            <button className="mc-tool-button" type="button" onClick={() => setResetNonce((value) => value + 1)}>
              <RotateCcw aria-hidden="true" />
              Reset layout
            </button>
            <button className="mc-tool-button" type="button" onClick={() => setFitNonce((value) => value + 1)}>
              <Expand aria-hidden="true" />
              Fit view
            </button>
            <button
              className="mc-icon-tool"
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            >
              {isFullscreen ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
            </button>
          </div>
          <div className="mc-map-split" data-panel={mapSelectedKey ? "open" : "closed"}>
            <section className="mc-map" aria-label="Service map">
              <MissionControlCanvas
                config={config}
                catalog={catalog}
                nodeStatuses={nodeStatuses}
                flowStatuses={flowStatuses}
                nowMs={nowMs}
                layout="auto"
                environment={environment}
                resetNonce={resetNonce}
                fitNonce={fitNonce}
                focusNodeKey={focusNodeKey}
                selectedNodeKey={mapSelectedKey}
                onSelectNode={setMapSelectedKey}
              />
            </section>
            {mapSelectedKey ? (
              <MissionControlNodePanel
                node={selectedNode}
                status={selectedStatus}
                nodeStatuses={nodeStatuses}
                config={config}
                environment={environment}
                liveEnvironment={liveEnvironment}
                onClose={() => setMapSelectedKey(null)}
                onSelectNode={setMapSelectedKey}
              />
            ) : null}
          </div>
        </div>
      )}
    </main>
  );
}
