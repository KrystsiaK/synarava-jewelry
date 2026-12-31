import { STOREFRONT_COPY_KEY } from "@/lib/content/storefront-copy-fields";
import type { ReconcileEntityType, ReconcileProgress } from "@/lib/shopify/reconciliation-types";

type Item = { type: ReconcileEntityType; label: string; href: string; left: number; reasons: Map<string, string[]> };

const MAX_REASON_LENGTH = 400;
/** The list travels with every admin page; the counts stay complete. */
const MAX_FAILED_LISTED = 50;

/** Shop-wide checks that belong to no single product, collection or page. */
export const SHOP_CHECKS = {
  productList: { label: "Product list", href: "/admin/products" },
  collectionList: { label: "Collection list", href: "/admin/collections" },
  freeShipping: { label: "Free shipping", href: "/admin/shared#shared-announcement-bar" },
} as const;

/**
 * Counts the full catalog check per item. One item (a product with all its
 * languages) has several checks and counts as finished after the last of them.
 */
export function createCatalogCheckProgress(source: {
  products: ReadonlyArray<{ id: string; name: string; shopifyProductId: string | null }>;
  collections: ReadonlyArray<{ id: string; name: string; shopifyCollectionId: string | null }>;
  pages: ReadonlyArray<{ id: string; slug: string; title: string }>;
  bindings: ReadonlyArray<{ id: string; entityId: string }>;
}) {
  const items = new Map<string, Item>();
  const open = new Map<string, Item>();
  let steps = 0;

  const addItem = (id: string, type: ReconcileEntityType, label: string, href: string) =>
    items.set(id, { type, label, href, left: 0, reasons: new Map() });
  const addCheck = (key: string, itemId: string) => {
    const item = items.get(itemId);
    // A binding can outlive its product; the check skips those, so does the counter.
    if (!item) return;
    item.left += 1;
    steps += 1;
    open.set(key, item);
  };

  for (const { id, name } of source.products) addItem(id, "PRODUCT", name, `/admin/products/${id}`);
  for (const { id, name } of source.collections) addItem(id, "COLLECTION", name, `/admin/collections/${id}`);
  for (const { id, slug, title } of source.pages) addItem(id, "PAGE", title, `/admin/pages/${slug}`);
  addItem(STOREFRONT_COPY_KEY, "STOREFRONT_COPY", "Shared texts", "/admin/shared");
  for (const [key, { label, href }] of Object.entries(SHOP_CHECKS)) {
    addItem(key, "STOREFRONT_COPY", label, href);
    addCheck(key, key);
  }
  // Texts kept in metaobjects use "<item id>:<definition>".
  for (const binding of source.bindings) addCheck(binding.id, binding.entityId.split(":")[0] ?? "");
  for (const { id, shopifyProductId } of source.products) if (shopifyProductId) addCheck(shopifyProductId, id);
  for (const { id, shopifyCollectionId } of source.collections) if (shopifyCollectionId) addCheck(shopifyCollectionId, id);

  const checkedItems = [...items.values()].filter((item) => item.left > 0);

  function fail(key: string, reason: string, locale?: string) {
    const reasons = open.get(key)?.reasons;
    reasons?.set(reason, [...(reasons.get(reason) ?? []), ...(locale ? [locale] : [])]);
  }
  function done(key: string) {
    const item = open.get(key);
    if (!item) return;
    item.left -= 1;
    open.delete(key);
  }

  return {
    fail,
    /** Safe to repeat: a check counts once. */
    done,
    /** The check reached its end: anything it had no reason to visit is settled. */
    finish() {
      for (const key of [...open.keys()]) done(key);
    },
    snapshot(): ReconcileProgress {
      const empty = () => ({ checked: 0, failed: 0, total: 0 });
      const groups: ReconcileProgress["groups"] = {
        PRODUCT: empty(), COLLECTION: empty(), PAGE: empty(), STOREFRONT_COPY: empty(),
      };
      const failed: ReconcileProgress["failed"] = [];
      for (const item of checkedItems) {
        const group = groups[item.type];
        group.total += 1;
        if (item.reasons.size > 0) {
          group.failed += 1;
          if (failed.length < MAX_FAILED_LISTED) failed.push({
            label: item.label,
            reason: [...item.reasons]
              .map(([reason, locales]) => (locales.length > 0 ? `${reason} (${locales.join(", ")})` : reason))
              .join(" ")
              .slice(0, MAX_REASON_LENGTH),
            href: item.href,
          });
        } else if (item.left === 0) {
          group.checked += 1;
        }
      }
      return { steps: { done: steps - open.size, total: steps }, groups, failed };
    },
  };
}

export type CatalogCheckProgress = ReturnType<typeof createCatalogCheckProgress>;

/** One total for the top bar. */
export function sumReconcileProgress(progress: ReconcileProgress) {
  return Object.values(progress.groups).reduce(
    (sum, group) => ({
      checked: sum.checked + group.checked,
      failed: sum.failed + group.failed,
      total: sum.total + group.total,
    }),
    { checked: 0, failed: 0, total: 0 },
  );
}
