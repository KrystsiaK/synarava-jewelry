import "server-only";

import { getStorefrontLocales } from "@/lib/i18n/storefront-locale-cache";
import { fetchShopifyShopIdentity } from "@/lib/shopify/admin";
import type { CatalogConflictSignals } from "@/lib/shopify/catalog-conflict-signals";
import { cleanupSyncHistoryBestEffort } from "@/lib/shopify/sync-history-retention";
import { ensureShopifyStoreBinding } from "@/lib/shopify/store-binding";
import {
  catalogConflictSignalsFromSyncResult,
  runSyncWaterfall,
  type RefreshShopifyStateScope,
  type SyncResourceType,
} from "@/lib/sync";

async function localeMeta() {
  const locales = await getStorefrontLocales();
  return locales.map((locale) => ({
    code: locale.code,
    name: locale.name,
    nativeName: locale.nativeName,
  }));
}

async function signalsFromWaterfall(
  scope: RefreshShopifyStateScope,
  requestedBy: string,
  rootEntityType: SyncResourceType,
  options?: { skipRefresh?: boolean; trigger?: "AUTO" | "MANUAL"; runId?: string },
): Promise<{
  signals: CatalogConflictSignals;
  warning?: string;
  alreadyRunning?: boolean;
  result: Awaited<ReturnType<typeof runSyncWaterfall>>["result"];
}> {
  const { result, warning, alreadyRunning } = await runSyncWaterfall({
    scope,
    requestedBy,
    skipRefresh: options?.skipRefresh,
    trigger: options?.trigger,
    runId: options?.runId,
  });
  const signals = catalogConflictSignalsFromSyncResult(
    result,
    rootEntityType,
    await localeMeta(),
  );
  return { signals, warning, alreadyRunning, result };
}

export async function getCatalogConflictSignals(adminUsername?: string): Promise<CatalogConflictSignals> {
  const { signals } = await signalsFromWaterfall(
    { kind: "catalog" },
    adminUsername ?? "system",
    "PRODUCT",
    { skipRefresh: true },
  );
  return signals;
}

/** Same signal shape as products; `products` map holds collection IDs. */
export async function getCollectionConflictSignals(): Promise<CatalogConflictSignals> {
  const { signals } = await signalsFromWaterfall(
    { kind: "collections" },
    "system",
    "COLLECTION",
    { skipRefresh: true },
  );
  return signals;
}

/** Catalog scope matches the Pages menu badge. skipRefresh: never calls Shopify. */
export async function getPageConflictSignals(): Promise<CatalogConflictSignals> {
  const { signals } = await signalsFromWaterfall(
    { kind: "catalog" },
    "system",
    "PAGE",
    { skipRefresh: true },
  );
  return signals;
}

/**
 * Scoped conflict check for one product (optional locale).
 * Waterfall: refresh Shopify → read Synarava → ONE compare → signals.
 */
export async function runProductConflictCheck({
  productId,
  locale,
  requestedBy,
}: {
  productId: string;
  locale?: string;
  requestedBy: string;
}): Promise<{
  signals: CatalogConflictSignals;
  warning?: string;
}> {
  return signalsFromWaterfall(
    { kind: "product", productId, locale },
    requestedBy,
    "PRODUCT",
  );
}

/**
 * Catalog-wide Check — single owner-model entry for the admin top-bar.
 * Full waterfall: Shopify copies (products + collections) + translations +
 * presence → one compare → counters. Product and collection banners both
 * derive from this run (via skipRefresh reads afterward).
 */
export async function runCatalogConflictCheck(
  requestedBy: string,
  options?: { trigger?: "AUTO" | "MANUAL"; runId?: string },
): Promise<{
  signals: CatalogConflictSignals;
  warning?: string;
  alreadyRunning?: boolean;
  result: Awaited<ReturnType<typeof runSyncWaterfall>>["result"];
}> {
  // ONE bind writer: top-bar Manual / once-per-login Auto, after shop identity, before refresh.
  const shop = await fetchShopifyShopIdentity();
  await ensureShopifyStoreBinding(shop.myshopifyDomain);

  const checked = await signalsFromWaterfall(
    { kind: "catalog" },
    requestedBy,
    "PRODUCT",
    { trigger: options?.trigger ?? "MANUAL", runId: options?.runId },
  );
  // Opportunistic 90-day retention — no app cron in this deployment
  // (same pattern as cleanupExpiredCustomerSessions). Never blocks/fails the check.
  void cleanupSyncHistoryBestEffort();
  return checked;
}

