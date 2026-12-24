import { describe, expect, it } from "vitest";

import { purchaseStockSignal } from "@/lib/commerce/purchase-availability";

describe("purchaseStockSignal", () => {
  it("is available, without a stock count, when purchasable", () => {
    expect(
      purchaseStockSignal({
        selectedVariant: { available: true, stockOnHand: 3 },
        purchasableVariantCount: 1,
      }),
    ).toEqual({
      canPurchase: true,
      labelKind: "available",
    });
  });

  it("keeps CTA enabled at zero qty (CONTINUE/untracked)", () => {
    expect(
      purchaseStockSignal({
        selectedVariant: { available: true, stockOnHand: 0 },
        purchasableVariantCount: 1,
      }),
    ).toEqual({
      canPurchase: true,
      labelKind: "available",
    });
  });

  it("disables purchase when the selected variant is not available", () => {
    expect(
      purchaseStockSignal({
        selectedVariant: { available: false, stockOnHand: 0 },
        purchasableVariantCount: 1,
      }),
    ).toEqual({
      canPurchase: false,
      labelKind: "out_of_stock",
    });
  });

  it("marks shopify_unavailable when no merchandise variants exist", () => {
    expect(
      purchaseStockSignal({
        selectedVariant: undefined,
        purchasableVariantCount: 0,
      }),
    ).toMatchObject({ canPurchase: false, labelKind: "shopify_unavailable" });
  });
});
