import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  nodeFindUnique: vi.fn(),
  nodeUpsert: vi.fn(),
  flowFindUnique: vi.fn(),
  flowUpsert: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    serviceNodeStatus: {
      findUnique: mocks.nodeFindUnique,
      upsert: mocks.nodeUpsert,
    },
    serviceFlowStatus: {
      findUnique: mocks.flowFindUnique,
      upsert: mocks.flowUpsert,
    },
    $disconnect: vi.fn(),
  },
}));

import { shouldAlertOnLevelChange } from "@/lib/mission-control/collector/alerts";
import { runCollectorProcess } from "@/lib/mission-control/collector/entry";
import { runCollectorOnce } from "@/lib/mission-control/collector/run-once";
import { sendTelegramAlert } from "@/lib/mission-control/collector/telegram";
import type { ServiceNodeStatusRecord } from "@/lib/mission-control/status";
import { getNodeFixConfig } from "@/lib/mission-control/wiring";

const emptyRunResult = {
  nodesUpserted: ["site-health"],
  flowsUpserted: ["site_to_db"],
  alertsSent: [] as string[],
  alertsFailed: [] as string[],
  driftKeys: [] as string[],
};

function node(
  partial: Pick<ServiceNodeStatusRecord, "nodeKey" | "level"> &
    Partial<ServiceNodeStatusRecord>,
): ServiceNodeStatusRecord {
  const checkedAt = partial.checkedAt ?? new Date("2026-10-19T22:00:00.000Z");
  return {
    message: partial.message ?? null,
    counters: partial.counters ?? null,
    href: partial.href ?? null,
    checkedAt,
    updatedAt: partial.updatedAt ?? checkedAt,
    ...partial,
  };
}

describe("shouldAlertOnLevelChange", () => {
  it("alerts on ok→down", () => {
    expect(shouldAlertOnLevelChange("ok", "down")).toBe(true);
  });

  it("does not alert on down→down", () => {
    expect(shouldAlertOnLevelChange("down", "down")).toBe(false);
  });

  it("does not alert on ok→ok", () => {
    expect(shouldAlertOnLevelChange("ok", "ok")).toBe(false);
  });

  it("alerts on null→warn (first observation into warn)", () => {
    expect(shouldAlertOnLevelChange(null, "warn")).toBe(true);
  });

  it("does not alert on down→ok", () => {
    expect(shouldAlertOnLevelChange("down", "ok")).toBe(false);
  });
});

describe("sendTelegramAlert", () => {
  it("skips when token/chat missing", async () => {
    const fetchFn = vi.fn();
    const result = await sendTelegramAlert("hi", {
      fetchFn,
      botToken: null,
      chatId: null,
    });
    expect(result).toEqual({
      ok: true,
      skipped: true,
      reason: "not_configured",
    });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("returns ok:false on HTTP failure without throwing", async () => {
    const fetchFn = vi.fn().mockResolvedValue({ ok: false, status: 500 });
    const result = await sendTelegramAlert("hi", {
      fetchFn,
      botToken: "token",
      chatId: "chat",
    });
    expect(result.ok).toBe(false);
    expect(fetchFn).toHaveBeenCalledOnce();
  });
});

describe("runCollectorOnce", () => {
  const now = new Date("2026-10-19T22:30:00.000Z");

  beforeEach(() => {
    mocks.nodeFindUnique.mockReset();
    mocks.nodeUpsert.mockReset();
    mocks.flowFindUnique.mockReset();
    mocks.flowUpsert.mockReset();
    mocks.flowFindUnique.mockResolvedValue(null);
    mocks.flowUpsert.mockImplementation(async (args: { create: unknown }) => ({
      ...(args.create as object),
      updatedAt: now,
    }));
    mocks.nodeUpsert.mockImplementation(async (args: { create: unknown }) => ({
      ...(args.create as object),
      updatedAt: now,
    }));
  });

  it("ok→down alerts once and upserts nodes", async () => {
    mocks.nodeFindUnique.mockImplementation(
      async ({ where }: { where: { nodeKey: string } }) => {
        if (where.nodeKey === "site-health") {
          return node({ nodeKey: "site-health", level: "ok" });
        }
        return null;
      },
    );

    const sendTelegram = vi.fn().mockResolvedValue({
      ok: true,
      skipped: false,
    });

    const result = await runCollectorOnce({
      now,
      env: {
        APP_URL: "https://shop.example",
        TELEGRAM_BOT_TOKEN: "token",
        TELEGRAM_CHAT_ID: "chat",
      },
      getSiteHealthStatus: async () =>
        node({
          nodeKey: "site-health",
          level: "down",
          message: "health unavailable (503)",
          href: "/api/health",
        }),
      getShopifySyncStatus: async () =>
        node({ nodeKey: "shopify-sync", level: "ok", message: "fresh" }),
      getOrdersStatus: async () =>
        node({ nodeKey: "orders", level: "ok", message: "ok" }),
      getAnalyticsStatus: async () =>
        node({ nodeKey: "analytics", level: "unknown", message: "not connected" }),
      sendTelegramAlert: sendTelegram,
    });

    expect(mocks.nodeUpsert).toHaveBeenCalledTimes(4);
    expect(result.nodesUpserted).toEqual([
      "site-health",
      "shopify-sync",
      "orders",
      "analytics",
    ]);
    expect(result.alertsSent).toEqual(["site-health"]);
    expect(sendTelegram).toHaveBeenCalledOnce();
    const alertText = sendTelegram.mock.calls[0][0] as string;
    expect(alertText).toContain("Site health → down");
    expect(alertText).toContain(
      "https://shop.example/admin/mission-control",
    );
    const siteHint = getNodeFixConfig("site-health")?.fixHint;
    expect(siteHint).toBeTruthy();
    expect(alertText).toContain(siteHint!);
    expect(alertText).not.toContain(
      "Open Mission Control, inspect the node, then follow the linked runbook.",
    );
    expect(mocks.flowUpsert).toHaveBeenCalled();
  });

  it("down→down does not alert", async () => {
    mocks.nodeFindUnique.mockResolvedValue(
      node({ nodeKey: "site-health", level: "down" }),
    );

    const sendTelegram = vi.fn();

    const result = await runCollectorOnce({
      now,
      env: {
        APP_URL: "https://shop.example",
        TELEGRAM_BOT_TOKEN: "token",
        TELEGRAM_CHAT_ID: "chat",
      },
      getSiteHealthStatus: async () =>
        node({ nodeKey: "site-health", level: "down" }),
      getShopifySyncStatus: async () =>
        node({ nodeKey: "shopify-sync", level: "down" }),
      getOrdersStatus: async () => node({ nodeKey: "orders", level: "down" }),
      getAnalyticsStatus: async () =>
        node({ nodeKey: "analytics", level: "down" }),
      sendTelegramAlert: sendTelegram,
    });

    expect(result.alertsSent).toEqual([]);
    expect(sendTelegram).not.toHaveBeenCalled();
    expect(mocks.nodeUpsert).toHaveBeenCalledTimes(4);
  });

  it("ok→ok does not alert", async () => {
    mocks.nodeFindUnique.mockResolvedValue(
      node({ nodeKey: "site-health", level: "ok" }),
    );
    const sendTelegram = vi.fn();

    const result = await runCollectorOnce({
      now,
      env: {
        APP_URL: "https://shop.example",
        TELEGRAM_BOT_TOKEN: "token",
        TELEGRAM_CHAT_ID: "chat",
      },
      getSiteHealthStatus: async () =>
        node({ nodeKey: "site-health", level: "ok" }),
      getShopifySyncStatus: async () =>
        node({ nodeKey: "shopify-sync", level: "ok" }),
      getOrdersStatus: async () => node({ nodeKey: "orders", level: "ok" }),
      getAnalyticsStatus: async () =>
        node({ nodeKey: "analytics", level: "ok" }),
      sendTelegramAlert: sendTelegram,
    });

    expect(result.alertsSent).toEqual([]);
    expect(sendTelegram).not.toHaveBeenCalled();
  });

  it("Telegram failure does not crash the run", async () => {
    mocks.nodeFindUnique.mockResolvedValue(null);

    const sendTelegram = vi.fn().mockResolvedValue({
      ok: false,
      skipped: false,
      error: "telegram HTTP 500",
    });
    const log = vi.fn();

    const result = await runCollectorOnce({
      now,
      env: {
        APP_URL: "https://shop.example",
        TELEGRAM_BOT_TOKEN: "token",
        TELEGRAM_CHAT_ID: "chat",
      },
      getSiteHealthStatus: async () =>
        node({ nodeKey: "site-health", level: "down" }),
      getShopifySyncStatus: async () =>
        node({ nodeKey: "shopify-sync", level: "ok" }),
      getOrdersStatus: async () => node({ nodeKey: "orders", level: "ok" }),
      getAnalyticsStatus: async () =>
        node({ nodeKey: "analytics", level: "ok" }),
      sendTelegramAlert: sendTelegram,
      log,
    });

    expect(result.nodesUpserted).toHaveLength(4);
    expect(result.alertsFailed).toEqual(["site-health"]);
    expect(result.alertsSent).toEqual([]);
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining("telegram alert failed for site-health"),
    );
  });

  it("calls node and flow upserts for live providers", async () => {
    mocks.nodeFindUnique.mockResolvedValue(null);

    await runCollectorOnce({
      now,
      env: { APP_URL: "https://shop.example" },
      getSiteHealthStatus: async () =>
        node({ nodeKey: "site-health", level: "ok" }),
      getShopifySyncStatus: async () =>
        node({ nodeKey: "shopify-sync", level: "ok" }),
      getOrdersStatus: async () => node({ nodeKey: "orders", level: "ok" }),
      getAnalyticsStatus: async () =>
        node({ nodeKey: "analytics", level: "ok" }),
      sendTelegramAlert: vi.fn(),
    });

    expect(mocks.nodeUpsert).toHaveBeenCalledTimes(4);
    expect(mocks.flowUpsert.mock.calls.length).toBeGreaterThan(0);
    const busKeys = mocks.flowUpsert.mock.calls.map(
      (call: [{ where: { busKey: string } }]) => call[0].where.busKey,
    );
    expect(busKeys).toEqual(
      expect.arrayContaining([
        "site_to_db",
        "shopify_to_products",
        "orders_pulse",
        "analytics_pulse",
      ]),
    );
  });

  it("stores missing env names only, never values", async () => {
    mocks.nodeFindUnique.mockResolvedValue(null);
    const secret = "clarity-secret-value-never-store";

    await runCollectorOnce({
      now,
      env: {
        APP_URL: "https://shop.example",
        CLARITY_API_TOKEN: secret,
        GA_PROPERTY_ID: "",
        GA_SERVICE_ACCOUNT_JSON: "",
        TELEGRAM_BOT_TOKEN: "telegram-bot-secret",
        TELEGRAM_CHAT_ID: "",
      },
      getSiteHealthStatus: async () =>
        node({ nodeKey: "site-health", level: "ok", counters: { latencyMs: 9 } }),
      getShopifySyncStatus: async () =>
        node({ nodeKey: "shopify-sync", level: "ok" }),
      getOrdersStatus: async () => node({ nodeKey: "orders", level: "ok" }),
      getAnalyticsStatus: async () =>
        node({ nodeKey: "analytics", level: "unknown" }),
      sendTelegramAlert: vi.fn(),
    });

    const writes = mocks.nodeUpsert.mock.calls.map(
      (call: [{ create: { nodeKey: string; counters: unknown } }]) => call[0].create,
    );
    const site = writes.find((row) => row.nodeKey === "site-health");
    const analytics = writes.find((row) => row.nodeKey === "analytics");
    expect(site?.counters).toEqual(
      expect.objectContaining({ missingEnv: ["TELEGRAM_CHAT_ID"] }),
    );
    expect(analytics?.counters).toEqual(
      expect.objectContaining({
        missingEnv: ["GA_PROPERTY_ID", "GA_SERVICE_ACCOUNT_JSON"],
      }),
    );
    const serialized = JSON.stringify(writes);
    expect(serialized).not.toContain(secret);
    expect(serialized).not.toContain("telegram-bot-secret");
    const busKeys = mocks.flowUpsert.mock.calls.map(
      (call: [{ where: { busKey: string } }]) => call[0].where.busKey,
    );
    expect(busKeys).toEqual(
      expect.arrayContaining([
        "site_to_db",
        "shopify_to_products",
        "orders_pulse",
        "analytics_pulse",
      ]),
    );
  });
});

describe("runCollectorProcess", () => {
  it("resolves the run, closes the client, then exits 0", async () => {
    const runOnce = vi.fn().mockResolvedValue(emptyRunResult);
    const disconnect = vi.fn().mockResolvedValue(undefined);
    const exit = vi.fn();
    const logInfo = vi.fn();

    await runCollectorProcess({ runOnce, disconnect, exit, logInfo });

    expect(runOnce).toHaveBeenCalledOnce();
    expect(disconnect).toHaveBeenCalledOnce();
    expect(exit).toHaveBeenCalledWith(0);
    expect(logInfo).toHaveBeenCalledWith(
      expect.stringContaining("mission-control collector: done"),
    );
    expect(disconnect.mock.invocationCallOrder[0]).toBeLessThan(
      exit.mock.invocationCallOrder[0],
    );
  });

  it("closes the client then exits 1 when the run fails", async () => {
    const runOnce = vi.fn().mockRejectedValue(new Error("probe failed"));
    const disconnect = vi.fn().mockResolvedValue(undefined);
    const exit = vi.fn();
    const logError = vi.fn();

    await runCollectorProcess({ runOnce, disconnect, exit, logError });

    expect(disconnect).toHaveBeenCalledOnce();
    expect(exit).toHaveBeenCalledWith(1);
    expect(logError).toHaveBeenCalledWith(
      "mission-control collector: failed — probe failed",
    );
    expect(disconnect.mock.invocationCallOrder[0]).toBeLessThan(
      exit.mock.invocationCallOrder[0],
    );
  });

  it("still exits after disconnect rejects", async () => {
    const runOnce = vi.fn().mockResolvedValue(emptyRunResult);
    const disconnect = vi.fn().mockRejectedValue(new Error("pool stuck"));
    const exit = vi.fn();

    await runCollectorProcess({ runOnce, disconnect, exit });

    expect(disconnect).toHaveBeenCalledOnce();
    expect(exit).toHaveBeenCalledWith(0);
  });
});
