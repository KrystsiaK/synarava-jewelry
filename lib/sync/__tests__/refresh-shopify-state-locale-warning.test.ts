import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  hasShopifyAdminConfig: vi.fn(() => true),
  beginCatalogCheckRun: vi.fn(),
  finishCatalogCheckRun: vi.fn(),
  runTranslationReconciliation: vi.fn(),
  scanAndSaveCatalogPresence: vi.fn(),
  scanAndSaveCollectionPresence: vi.fn(),
  heartbeatCatalogCheckRun: vi.fn(),
  findManyProducts: vi.fn(async () => []),
  findManyCollections: vi.fn(async () => []),
  refreshFreeShippingThresholdShopifyState: vi.fn(async () => ({
    window: { freeShippingMinSubtotal: null },
    error: null,
  })),
  refreshAnnouncementBarShopifySnapshot: vi.fn(async () => undefined),
  getPublishedStorefrontLocales: vi.fn(async () => []),
}));

vi.mock("@/lib/shopify/admin", () => ({
  hasShopifyAdminConfig: mocks.hasShopifyAdminConfig,
}));
vi.mock("@/lib/shopify/product-sync", () => ({
  refreshShopifyProductState: vi.fn(),
}));
vi.mock("@/lib/shopify/collection-presence-server", () => ({
  refreshShopifyCollectionState: vi.fn(),
  scanAndSaveCollectionPresence: mocks.scanAndSaveCollectionPresence,
}));
vi.mock("@/lib/shopify/catalog-presence-server", () => ({
  scanAndSaveCatalogPresence: mocks.scanAndSaveCatalogPresence,
}));
vi.mock("@/lib/shopify/reconciliation-run", () => ({
  beginCatalogCheckRun: mocks.beginCatalogCheckRun,
  finishCatalogCheckRun: mocks.finishCatalogCheckRun,
  runTranslationReconciliation: mocks.runTranslationReconciliation,
  heartbeatCatalogCheckRun: mocks.heartbeatCatalogCheckRun,
}));
vi.mock("@/lib/i18n/storefront-locale-cache", () => ({
  getPublishedStorefrontLocales: mocks.getPublishedStorefrontLocales,
}));
vi.mock("@/lib/shopify/free-shipping-threshold", () => ({
  refreshFreeShippingThresholdShopifyState: mocks.refreshFreeShippingThresholdShopifyState,
}));
vi.mock("@/lib/content/announcement-bar", () => ({
  refreshAnnouncementBarShopifySnapshot: mocks.refreshAnnouncementBarShopifySnapshot,
}));
vi.mock("@/lib/db", () => ({
  db: {
    product: { findMany: mocks.findManyProducts },
    collection: { findMany: mocks.findManyCollections },
    shopifyTranslationBinding: { count: vi.fn(async () => 0) },
  },
}));

import { refreshShopifyState } from "@/lib/sync/refresh-shopify-state";
import { shopRegistryLocalesMissingWarning } from "@/lib/shopify/shop-locale-write-gate";

const languagesWarning = shopRegistryLocalesMissingWarning({
  shopDomain: "example.myshopify.com",
  shopLocales: ["en", "ru"],
  missingRegistryLocales: ["pt-PT"],
});

describe("refreshShopifyState catalog locale-missing warning", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.hasShopifyAdminConfig.mockReturnValue(true);
    mocks.beginCatalogCheckRun.mockResolvedValue({
      status: "started",
      run: { id: "run-1", status: "RUNNING" },
    });
    mocks.scanAndSaveCatalogPresence.mockResolvedValue([]);
    mocks.scanAndSaveCollectionPresence.mockResolvedValue([]);
    mocks.finishCatalogCheckRun.mockImplementation(async (_id: string, result: { status: string; error?: string | null }) => ({
      id: "run-1",
      status: result.status,
      error: result.error ?? null,
    }));
  });

  it("finishes SUCCEEDED when the only warning is registry locales not in shop", async () => {
    mocks.runTranslationReconciliation.mockResolvedValue({
      run: { id: "run-1", error: languagesWarning, status: "RUNNING" },
      reused: false,
      checkedCount: 2,
      differenceCount: 0,
      translationStatus: "SUCCEEDED",
      translationError: languagesWarning,
    });

    const result = await refreshShopifyState({ kind: "catalog" }, "admin", { trigger: "MANUAL" });

    expect(mocks.finishCatalogCheckRun).toHaveBeenCalledWith(
      "run-1",
      expect.objectContaining({
        status: "SUCCEEDED",
        error: languagesWarning,
      }),
    );
    expect(result.runStatus).toBe("SUCCEEDED");
    expect(result.warning).toBe(languagesWarning);
  });

  it("continues a catalog run that POST already started (already_running, no local worker)", async () => {
    mocks.beginCatalogCheckRun.mockResolvedValue({
      status: "already_running",
      run: { id: "run-1", status: "RUNNING" },
    });
    mocks.runTranslationReconciliation.mockResolvedValue({
      run: { id: "run-1", error: null, status: "RUNNING" },
      reused: false,
      checkedCount: 0,
      differenceCount: 0,
      translationStatus: "SUCCEEDED",
      translationError: null,
    });

    const result = await refreshShopifyState({ kind: "catalog" }, "admin", { trigger: "MANUAL" });

    expect(mocks.runTranslationReconciliation).toHaveBeenCalledWith({
      trigger: "MANUAL",
      requestedBy: "admin",
      attachToRunId: "run-1",
    });
    expect(result.alreadyRunning).toBeUndefined();
    expect(result.ok).toBe(true);
  });
});
