import { describe, expect, it } from "vitest";

import {
  signalState,
  syncSignalDetail,
} from "@/components/admin/translations/admin-shopify-sync-signal";
import type { ReconcileProgress, ReconcileRunSummary } from "@/lib/shopify/reconciliation-types";
import { shopRegistryLocalesMissingWarning } from "@/lib/shopify/shop-locale-write-gate";

function run(overrides: Partial<ReconcileRunSummary> = {}): ReconcileRunSummary {
  return {
    id: "run-1",
    trigger: "AUTO",
    status: "SUCCEEDED",
    checkedCount: 1,
    differenceCount: 0,
    error: null,
    startedAt: "2026-01-01T00:00:00.000Z",
    completedAt: "2026-01-01T00:01:00.000Z",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:01:00.000Z",
    ...overrides,
  };
}

function progress(done: number, failed: number): ReconcileProgress {
  const none = { checked: 0, failed: 0, total: 0 };
  return {
    steps: { done, total: 10 },
    groups: {
      PRODUCT: { checked: 5, failed, total: 8 },
      COLLECTION: { checked: 1, failed: 0, total: 2 },
      PAGE: none,
      STOREFRONT_COPY: none,
    },
    failed: [],
  };
}

const languagesWarning = shopRegistryLocalesMissingWarning({
  shopDomain: "example.myshopify.com",
  shopLocales: ["en", "ru"],
  missingRegistryLocales: ["pt-PT"],
});

describe("AdminShopifySyncSignal counter", () => {
  it("counts checked items and failures while the check runs", () => {
    expect(signalState(run({ status: "RUNNING", progress: progress(6, 2) }), true, null)).toEqual({
      kind: "checking",
      label: "Checking 6 of 10, 2 failed",
      counter: { checked: 6, failed: 2, total: 10 },
    });
  });

  it("keeps the numbers after a check that reached its end with failures", () => {
    expect(signalState(run({ status: "PARTIAL", progress: progress(10, 2), error: "x" }), true, null)).toMatchObject({
      kind: "partial",
      label: "Checked 6 of 10, 2 failed",
    });
  });

  it("shows Check failed, not a count, when the check broke off or no item explains the failure", () => {
    expect(signalState(run({ status: "FAILED", progress: progress(6, 2), error: "timed out" }), true, null).kind).toBe("failed");
    expect(signalState(run({ status: "PARTIAL", progress: progress(10, 0), error: "x" }), true, null).kind).toBe("failed");
    const nothingChecked = progress(10, 8);
    nothingChecked.groups.PRODUCT.checked = 0;
    nothingChecked.groups.COLLECTION = { checked: 0, failed: 2, total: 2 };
    expect(signalState(run({ status: "PARTIAL", progress: nothingChecked, error: "401" }), true, null).kind).toBe("failed");
    expect(signalState(run({ status: "PARTIAL", progress: progress(10, 2) }), true, "network down").kind).toBe("failed");
  });
});

describe("AdminShopifySyncSignal state priority", () => {
  it("treats requestError as failed even when run is null (errored first AUTO)", () => {
    expect(signalState(null, true, "network down").kind).toBe("failed");
  });

  it("does not show checking when requestError is set alongside a stale run", () => {
    expect(signalState(run({ status: "RUNNING" }), true, "poll failed").kind).toBe("failed");
  });

  it("keeps PARTIAL/FAILED as failed (top bar red) and surfaces run.error", () => {
    const partial = run({
      status: "PARTIAL",
      error: "1 check could not be completed. product-1 (ru): Shopify Admin API 429: throttled",
    });
    const state = signalState(partial, true, null);
    expect(state).toEqual({ kind: "failed", label: "Check failed" });
    expect(syncSignalDetail(partial, null, state.kind)).toBe(partial.error);

    const failed = run({ status: "FAILED", error: "Shopify connection is not configured." });
    expect(signalState(failed, true, null).kind).toBe("failed");
    expect(syncSignalDetail(failed, null, "failed")).toBe(failed.error);
  });

  it("shows yellow Languages missing in Shopify when SUCCEEDED with registry-missing warning", () => {
    const missing = run({ status: "SUCCEEDED", error: languagesWarning });
    const state = signalState(missing, true, null);
    expect(state).toEqual({
      kind: "languages-missing",
      label: "Languages missing in Shopify",
    });
    expect(syncSignalDetail(missing, null, state.kind)).toBe(languagesWarning);
  });

  it("does not treat API failure text as languages-missing even if warning substring appears", () => {
    const mixed = run({
      status: "PARTIAL",
      error: `1 check could not be completed. product-1 (ru): boom. ${languagesWarning}`,
    });
    expect(signalState(mixed, true, null).kind).toBe("failed");
  });
});
