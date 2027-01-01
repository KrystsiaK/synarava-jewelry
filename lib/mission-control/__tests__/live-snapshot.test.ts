import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/mission-control/providers/site-health", () => ({
  getSiteHealthStatus: vi.fn(async () => ({
    nodeKey: "site-health",
    level: "ok",
    message: "pong",
    counters: { latencyMs: 1 },
    href: "/api/health",
    checkedAt: new Date("2026-10-19T22:00:00.000Z"),
    updatedAt: new Date("2026-10-19T22:00:00.000Z"),
  })),
}));

vi.mock("@/lib/mission-control/providers/shopify-sync", () => ({
  getShopifySyncStatus: vi.fn(async () => ({
    nodeKey: "shopify-sync",
    level: "ok",
    message: "fresh",
    counters: { ageHours: 1 },
    href: "/admin/products",
    checkedAt: new Date("2026-10-19T22:00:00.000Z"),
    updatedAt: new Date("2026-10-19T22:00:00.000Z"),
  })),
}));

vi.mock("@/lib/mission-control/providers/orders", () => ({
  getOrdersStatus: vi.fn(async () => ({
    nodeKey: "orders",
    level: "ok",
    message: "counters",
    counters: { paid: 1, cancelled: 0, failedRecent: 0 },
    href: "/admin/orders",
    checkedAt: new Date("2026-10-19T22:00:00.000Z"),
    updatedAt: new Date("2026-10-19T22:00:00.000Z"),
  })),
}));

const COLLECTOR_AT = new Date("2026-10-19T21:55:00.000Z");

vi.mock("@/lib/mission-control/status", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/mission-control/status")>();
  return {
    ...actual,
    readLatestCollectorCheckedAt: vi.fn(async () => COLLECTOR_AT),
    readServiceNodeStatus: vi.fn(async (nodeKey: string) => {
      if (nodeKey === "site-health") {
        return {
          nodeKey: "site-health",
          level: "ok",
          message: "stored",
          counters: { missingEnv: [] },
          href: "/api/health",
          checkedAt: new Date("2026-10-19T21:50:00.000Z"),
          updatedAt: new Date("2026-10-19T21:50:00.000Z"),
        };
      }
      if (nodeKey !== "analytics") return null;
      return {
        nodeKey: "analytics",
        level: "ok",
        message: "No analytics issues above threshold",
        counters: { clarityCallsUsedToday: 1, missingEnv: [] },
        href: "/admin/mission-control",
        checkedAt: new Date("2026-10-19T21:50:00.000Z"),
        updatedAt: new Date("2026-10-19T21:50:00.000Z"),
      };
    }),
    readAllServiceFlowStatuses: vi.fn(async () => [
      {
        busKey: "site_to_db",
        lastFlowAt: new Date("2026-10-19T21:50:00.000Z"),
        level: "ok",
        updatedAt: new Date("2026-10-19T21:50:00.000Z"),
      },
    ]),
  };
});

import {
  COLLECTOR_ONLY_LIVE_KEYS,
  LIVE_NODE_KEYS,
  loadMissionControlSnapshot,
  placeholderNodeStatusesFromFixtures,
} from "@/lib/mission-control/live-snapshot";
import { MISSION_CONTROL_NODE_STATUS_FIXTURES } from "@/lib/mission-control/fixtures";
import { readLatestCollectorCheckedAt } from "@/lib/mission-control/status";

describe("Mission Control Stage 4 live snapshot", () => {
  it("exposes four live node keys including collector-only analytics", () => {
    expect([...LIVE_NODE_KEYS].sort()).toEqual(
      ["analytics", "orders", "shopify-sync", "site-health"].sort(),
    );
    expect([...COLLECTOR_ONLY_LIVE_KEYS]).toEqual(["analytics"]);
  });

  it("keeps fixture statuses only for non-live placeholders", () => {
    const placeholders = placeholderNodeStatusesFromFixtures(
      MISSION_CONTROL_NODE_STATUS_FIXTURES,
    );
    const keys = placeholders.map((row) => row.nodeKey).sort();
    expect(keys).toEqual(["db", "products", "sentry"]);
    expect(keys.some((key) => LIVE_NODE_KEYS.includes(key as never))).toBe(
      false,
    );
  });

  it("returns live providers only and reads flow rows from the database", async () => {
    const snapshot = await loadMissionControlSnapshot();
    const keys = snapshot.nodeStatuses.map((row) => row.nodeKey).sort();

    expect(keys).toEqual(["analytics", "orders", "shopify-sync", "site-health"]);
    expect(keys).not.toContain("sentry");
    expect(keys).not.toContain("db");
    expect(keys).not.toContain("products");
    expect(snapshot.showPlaceholderNotice).toBe(false);
    expect(snapshot.placeholderNodeKeys).toEqual([]);
    expect(snapshot.flowStatuses.map((row) => row.busKey)).toEqual(["site_to_db"]);
    expect(snapshot.collectorCheckedAt).toEqual(COLLECTOR_AT);
    expect(readLatestCollectorCheckedAt).toHaveBeenCalledWith(LIVE_NODE_KEYS);
    expect(
      snapshot.nodeStatuses.find((row) => row.nodeKey === "site-health")?.counters,
    ).toEqual(expect.objectContaining({ missingEnv: [] }));
  });
});
