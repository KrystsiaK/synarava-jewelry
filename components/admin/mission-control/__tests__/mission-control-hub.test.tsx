import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MissionControlHub } from "@/components/admin/mission-control/mission-control-hub";
import type { ServiceNodeStatusRecord } from "@/lib/mission-control/status";

vi.mock("@xyflow/react", () => ({
  ReactFlowProvider: ({ children }: { children: unknown }) => children,
  ReactFlow: () => null,
  Background: () => null,
  MiniMap: () => null,
  Controls: () => null,
  useNodesState: (nodes: unknown[]) => [nodes, vi.fn(), vi.fn()],
  useReactFlow: () => ({ fitView: vi.fn(), getNode: vi.fn(), setCenter: vi.fn(), getInternalNode: vi.fn(), getViewport: () => ({ x: 0, y: 0, zoom: 1 }), setViewport: vi.fn() }),
  useStore: (select: (state: { width: number }) => number) => select({ width: 1000 }),
}));

const NOW = new Date("2026-10-19T22:00:00.000Z");

const liveNode: ServiceNodeStatusRecord = {
  nodeKey: "site-health",
  level: "ok",
  message: "pong",
  counters: { latencyMs: 1, missingEnv: [] },
  href: "/api/health",
  checkedAt: NOW,
  updatedAt: NOW,
};

const placeholderNode: ServiceNodeStatusRecord = {
  nodeKey: "sentry",
  level: "unknown",
  message: "not connected",
  counters: null,
  href: "https://sentry.io",
  checkedAt: NOW,
  updatedAt: NOW,
};

function liveIssue(nodeKey: string, level: "warn" | "down" | "unknown"): ServiceNodeStatusRecord {
  return {
    ...liveNode,
    nodeKey,
    level,
    message: `${nodeKey} ${level}`,
  };
}

describe("MissionControlHub status screen", () => {
  it("does not render the demo banner", () => {
    render(
      <MissionControlHub
        nodeStatuses={[liveNode, placeholderNode]}
        flowStatuses={[]}
        nowMs={NOW.getTime()}
        showPlaceholderNotice
        placeholderNodeKeys={["sentry"]}
      />,
    );

    expect(screen.queryByTestId("mc-fixture-notice")).not.toBeInTheDocument();
  });

  it("hides the notice when only live nodes are shown", () => {
    render(
      <MissionControlHub
        nodeStatuses={[liveNode]}
        flowStatuses={[]}
        nowMs={NOW.getTime()}
        showPlaceholderNotice={false}
      />,
    );

    expect(screen.queryByTestId("mc-fixture-notice")).not.toBeInTheDocument();
  });

  it("lists warn and down live nodes under Broken, unknown under Set up", () => {
    render(
      <MissionControlHub
        nodeStatuses={[
          liveNode,
          liveIssue("shopify-sync", "warn"),
          liveIssue("orders", "down"),
          liveIssue("analytics", "unknown"),
          placeholderNode,
        ]}
        flowStatuses={[]}
        nowMs={NOW.getTime()}
        collectorCheckedAt={NOW}
        placeholderNodeKeys={["sentry"]}
      />,
    );

    expect(screen.getByTestId("mc-status-row-orders")).toBeInTheDocument();
    expect(screen.getByTestId("mc-status-row-shopify-sync")).toBeInTheDocument();
    expect(screen.getByTestId("mc-status-row-analytics")).toBeInTheDocument();
    expect(screen.queryByTestId("mc-status-row-site-health")).toBeInTheDocument();
    expect(screen.queryByTestId("mc-status-row-sentry")).not.toBeInTheDocument();
  });

  it("treats missing collectorCheckedAt as stale even when probes look fresh", () => {
    render(
      <MissionControlHub
        nodeStatuses={[liveNode]}
        flowStatuses={[]}
        nowMs={NOW.getTime()}
      />,
    );

    expect(screen.getByText("Collector looks stale")).toBeInTheDocument();
    expect(screen.getByTestId("mc-collector-stale")).toHaveAttribute("data-stale", "true");
    expect(screen.getByTestId("mc-collector-stale")).toHaveTextContent(
      "Collector heartbeat is stale or missing",
    );
  });

  it("treats an old collectorCheckedAt as stale even when live probes are ok", () => {
    render(
      <MissionControlHub
        nodeStatuses={[liveNode]}
        flowStatuses={[]}
        nowMs={NOW.getTime()}
        collectorCheckedAt={new Date(NOW.getTime() - 60 * 60 * 1000)}
      />,
    );

    expect(screen.getByText("Collector looks stale")).toBeInTheDocument();
    expect(screen.getByTestId("mc-collector-stale")).toHaveAttribute("data-stale", "true");
  });

  it("shows a fresh collector heartbeat without all-clear when live is unhealthy", () => {
    render(
      <MissionControlHub
        nodeStatuses={[liveIssue("orders", "down")]}
        flowStatuses={[]}
        nowMs={NOW.getTime()}
        collectorCheckedAt={NOW}
      />,
    );

    expect(screen.getByText("Collector checked")).toBeInTheDocument();
    expect(screen.getByTestId("mc-status-row-orders")).toBeInTheDocument();
  });

  it("shows healthy collector state when live is ok and heartbeat is fresh", () => {
    render(
      <MissionControlHub
        nodeStatuses={[
          liveNode,
          { ...liveNode, nodeKey: "shopify-sync", message: "fresh" },
          { ...liveNode, nodeKey: "orders", message: "ok" },
          { ...liveNode, nodeKey: "analytics", message: "ok", counters: { missingEnv: [] } },
        ]}
        flowStatuses={[]}
        nowMs={NOW.getTime()}
        collectorCheckedAt={NOW}
      />,
    );

    expect(screen.getByText("Collector checked")).toBeInTheDocument();
    expect(screen.getByTestId("mc-collector-fresh")).toHaveAttribute("data-stale", "false");
    expect(screen.getByText("The shop works.")).toBeInTheDocument();
  });

  it("opens Map and keeps the stale warning", async () => {
    const user = userEvent.setup();
    render(
      <MissionControlHub
        nodeStatuses={[liveNode]}
        flowStatuses={[]}
        nowMs={NOW.getTime()}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Map" }));
    expect(screen.getByText("Collector looks stale")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Fit view" })).toBeInTheDocument();
    expect(screen.queryByTestId("mc-node-panel")).not.toBeInTheDocument();
  });

  it("shows the unmeasured count once and expands that row", async () => {
    const user = userEvent.setup();
    render(
      <MissionControlHub
        nodeStatuses={[liveNode]}
        flowStatuses={[]}
        nowMs={NOW.getTime()}
        collectorCheckedAt={NOW}
      />,
    );
    const toggle = screen.getByRole("button", { name: /Not measured/i });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText(/\d+ not measured/i)).not.toBeInTheDocument();
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByTestId("mc-status-row-db")).toBeInTheDocument();
  });
});
