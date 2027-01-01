import { describe, expect, it } from "vitest";
import { ANALYTICS_NOT_CONNECTED_MESSAGE } from "@/lib/mission-control/analytics/types";
import type { ServiceNodeStatusRecord } from "@/lib/mission-control/status";
import {
  allReachableNodeKeys,
  buildStatusBoard,
} from "@/lib/mission-control/status-board";
import { getMissionControlWiringConfig } from "@/lib/mission-control/wiring";

const NOW = new Date("2026-12-31T12:00:00.000Z");
const config = getMissionControlWiringConfig();

function row(
  nodeKey: string,
  level: ServiceNodeStatusRecord["level"],
  extras: Partial<ServiceNodeStatusRecord> = {},
): ServiceNodeStatusRecord {
  return {
    nodeKey,
    level,
    message: extras.message ?? `${nodeKey} ${level}`,
    counters: extras.counters ?? null,
    href: extras.href ?? null,
    checkedAt: extras.checkedAt ?? NOW,
    updatedAt: extras.updatedAt ?? NOW,
  };
}

describe("Mission Control status board", () => {
  it("groups ok, warn, down, unknown, and missing keys", () => {
    const board = buildStatusBoard({
      config,
      collectorStale: false,
      collectorCheckedAt: NOW,
      nodeStatuses: [
        row("site-health", "ok", {
          message: "Answers in 12 ms",
          counters: { missingEnv: ["TELEGRAM_BOT_TOKEN"] },
        }),
        row("shopify-sync", "warn", { message: "Last sync is stale" }),
        row("orders", "down", { message: "Webhook intake failed" }),
        row("analytics", "unknown", {
          message: ANALYTICS_NOT_CONNECTED_MESSAGE,
          counters: { missingEnv: ["CLARITY_API_TOKEN", "GA_PROPERTY_ID"] },
        }),
      ],
    });

    expect(board.groups.broken.map((item) => item.widgetKey)).toEqual([
      "shopify-sync",
      "orders",
    ]);
    expect(board.groups.setup.map((item) => item.widgetKey)).toEqual(
      expect.arrayContaining(["analytics", "sku-telegram"]),
    );
    expect(board.groups.working.map((item) => item.widgetKey)).toEqual([
      "site-health",
    ]);
    expect(board.summaryTitle).toBe("2 things are broken.");
    expect(board.defaultSelectedKey).toBe("shopify-sync");
  });

  it("never says the shop is fine when the checker is stale or has never run", () => {
    const liveOk = [
      row("site-health", "ok", { counters: { missingEnv: [] } }),
      row("shopify-sync", "ok"),
      row("orders", "ok"),
      row("analytics", "ok", { counters: { missingEnv: [] } }),
    ];

    const stale = buildStatusBoard({
      config,
      collectorStale: true,
      collectorCheckedAt: NOW,
      nodeStatuses: liveOk,
    });
    expect(stale.summaryTitle).toBe("The checker looks stale.");
    expect(stale.summaryTitle.toLowerCase()).not.toContain("shop works");

    const never = buildStatusBoard({
      config,
      collectorStale: true,
      collectorCheckedAt: null,
      nodeStatuses: liveOk,
    });
    expect(never.summaryTitle).toBe("The checker has never run.");
  });

  it("says all fine only when measured nodes are ok and the checker is fresh", () => {
    const board = buildStatusBoard({
      config,
      collectorStale: false,
      collectorCheckedAt: NOW,
      nodeStatuses: [
        row("site-health", "ok", { counters: { missingEnv: [] } }),
        row("shopify-sync", "ok"),
        row("orders", "ok"),
        row("analytics", "ok", { counters: { missingEnv: [] } }),
      ],
    });
    expect(board.summaryTitle).toBe("The shop works.");
    expect(board.groups.setup).toEqual([]);
    expect(board.groups.broken).toEqual([]);
  });

  it("says Not checked when a live node is unknown and no keys are missing", () => {
    const board = buildStatusBoard({
      config,
      collectorStale: false,
      collectorCheckedAt: NOW,
      nodeStatuses: [
        row("shopify-sync", "unknown", {
          message: "Not set up",
          counters: { missingEnv: [] },
        }),
      ],
    });
    expect(
      board.groups.setup.find((item) => item.widgetKey === "shopify-sync")?.line,
    ).toBe("Not checked");
  });

  it("shows Not checked when missing-key names were never stored", () => {
    const board = buildStatusBoard({
      config,
      collectorStale: false,
      collectorCheckedAt: NOW,
      nodeStatuses: [
        row("site-health", "ok"),
        row("analytics", "unknown", {
          message: ANALYTICS_NOT_CONNECTED_MESSAGE,
        }),
      ],
    });
    expect(
      board.groups.setup.find((item) => item.widgetKey === "analytics")?.line,
    ).toBe("Not checked");
    expect(
      board.groups.setup.find((item) => item.widgetKey === "sku-telegram")?.line,
    ).toBe("Not checked");
  });

  it("reaches every wiring node from the list", () => {
    const board = buildStatusBoard({
      config,
      collectorStale: false,
      collectorCheckedAt: NOW,
      nodeStatuses: [
        row("site-health", "ok", { counters: { missingEnv: [] } }),
        row("shopify-sync", "ok"),
        row("orders", "ok"),
        row("analytics", "ok", { counters: { missingEnv: [] } }),
      ],
    });
    const keys = allReachableNodeKeys(board).sort();
    expect(keys).toHaveLength(33);
    expect(keys).toEqual(config.nodes.map((node) => node.widgetKey).sort());
    expect(board.groups.unmeasured.length).toBeGreaterThan(0);
    expect(
      board.groups.unmeasured.every((item) =>
        item.line === "Not built yet" || item.line === "Listed on the map only",
      ),
    ).toBe(true);
  });
});
