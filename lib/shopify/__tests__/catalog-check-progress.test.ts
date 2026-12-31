import { describe, expect, it } from "vitest";

import { createCatalogCheckProgress, sumReconcileProgress } from "@/lib/shopify/catalog-check-progress";

function create() {
  return createCatalogCheckProgress({
    products: [
      { id: "p1", name: "Ring", shopifyProductId: "gid://shopify/Product/1" },
      { id: "p2", name: "Not in Shopify", shopifyProductId: null },
    ],
    collections: [{ id: "c1", name: "Charms", shopifyCollectionId: "gid://shopify/Collection/1" }],
    pages: [{ id: "pg1", slug: "about", title: "About" }],
    bindings: [
      { id: "b1", entityId: "p1" },
      { id: "b2", entityId: "p1:product_detail_copy" },
      { id: "b3", entityId: "pg1" },
      { id: "b4", entityId: "storefront-copy-v1" },
      { id: "b5", entityId: "deleted-product" },
    ],
  });
}

describe("catalog check progress", () => {
  it("counts only items that have something to check", () => {
    const { groups, steps } = create().snapshot();
    expect(groups.PRODUCT.total).toBe(1);
    expect(groups.COLLECTION.total).toBe(1);
    expect(groups.PAGE.total).toBe(1);
    // Shared texts, product list, collection list, free shipping.
    expect(groups.STOREFRONT_COPY.total).toBe(4);
    expect(steps).toEqual({ done: 0, total: 9 });
  });

  it("counts a product once, after the last of its checks", () => {
    const progress = create();
    progress.done("b1");
    progress.done("b1");
    progress.done("b2");
    expect(progress.snapshot().groups.PRODUCT.checked).toBe(0);
    expect(progress.snapshot().steps.done).toBe(2);
    progress.done("gid://shopify/Product/1");
    expect(progress.snapshot().groups.PRODUCT.checked).toBe(1);
  });

  it("reports a failed item once, with the languages behind each reason", () => {
    const progress = create();
    progress.fail("b1", "throttled", "pt-PT");
    progress.fail("b1", "throttled", "ru");
    progress.done("b1");
    progress.fail("gid://shopify/Product/1", "not found");
    progress.finish();
    const snapshot = progress.snapshot();
    expect(snapshot.failed).toEqual([
      { label: "Ring", reason: "throttled (pt-PT, ru) not found", href: "/admin/products/p1" },
    ]);
    expect(sumReconcileProgress(snapshot)).toEqual({ checked: 6, failed: 1, total: 7 });
    expect(snapshot.steps).toEqual({ done: 9, total: 9 });
  });

  it("lists at most 50 failed items but counts all of them", () => {
    const progress = createCatalogCheckProgress({
      products: Array.from({ length: 60 }, (_, i) => ({ id: `p${i}`, name: `Ring ${i}`, shopifyProductId: `gid://${i}` })),
      collections: [], pages: [], bindings: [],
    });
    for (let i = 0; i < 60; i += 1) progress.fail(`gid://${i}`, "401");
    const snapshot = progress.snapshot();
    expect(snapshot.groups.PRODUCT.failed).toBe(60);
    expect(snapshot.failed).toHaveLength(50);
  });
});
