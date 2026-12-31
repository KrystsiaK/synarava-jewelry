import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  runSyncWaterfall: vi.fn(),
  getStorefrontLocales: vi.fn(),
}));

vi.mock("@/lib/sync", async () => {
  const actual = await vi.importActual<typeof import("@/lib/sync")>("@/lib/sync");
  return {
    ...actual,
    runSyncWaterfall: mocks.runSyncWaterfall,
  };
});
vi.mock("@/lib/i18n/storefront-locale-cache", () => ({
  getStorefrontLocales: mocks.getStorefrontLocales,
}));
vi.mock("@/lib/shopify/admin", () => ({ fetchShopifyShopIdentity: vi.fn() }));
vi.mock("@/lib/shopify/store-binding", () => ({
  ensureShopifyStoreBinding: vi.fn(),
  assertShopifyStoreBinding: vi.fn(),
}));
vi.mock("@/lib/shopify/sync-history-retention", () => ({
  cleanupSyncHistoryBestEffort: vi.fn(),
}));

import { getPageConflictSignals } from "@/lib/shopify/catalog-conflict-signals-server";
import { emptySyncResult, selectAdminNavSyncCounts, type SyncLeaf } from "@/lib/sync";

function pageLeaf(id: string, resourceId: string): SyncLeaf {
  return {
    id,
    resourceType: "PAGE",
    resourceId,
    kind: "commerce",
    locale: null,
    fieldKey: "title",
    label: "Title",
    synaravaValue: "Home",
    shopifyValue: "Homepage",
    allowedDirections: ["SHOPIFY_TO_SYNARAVA"],
    blockedReason: null,
    sourceId: null,
    path: null,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getStorefrontLocales.mockResolvedValue([{ code: "en", name: "English", nativeName: "English" }]);
});

describe("getPageConflictSignals", () => {
  it("reads catalog skipRefresh PAGE signals so the list total equals the menu badge", async () => {
    const result = emptySyncResult({
      state: "ready",
      checkedAt: "2026-01-02T00:00:00.000Z",
      leaves: [
        pageLeaf("page-leaf-1", "page-home"),
        pageLeaf("page-leaf-2", "page-shop"),
        { ...pageLeaf("product-leaf", "prod-1"), resourceType: "PRODUCT" },
      ],
    });
    mocks.runSyncWaterfall.mockResolvedValue({ result });

    const signals = await getPageConflictSignals();

    expect(mocks.runSyncWaterfall).toHaveBeenCalledWith({
      scope: { kind: "catalog" },
      requestedBy: "system",
      skipRefresh: true,
      trigger: undefined,
      runId: undefined,
    });
    expect(signals.totalCount).toBe(selectAdminNavSyncCounts(result).pages);
    expect(signals.totalCount).toBe(2);
  });
});
