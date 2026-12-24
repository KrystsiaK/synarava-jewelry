/**
 * Shared storefront purchase availability presentation.
 * One rule for the stock label + CTA disable — no per-button ad-hoc checks.
 *
 * `available` comes from catalog (`isVariantPurchasable` + Shopify snapshot).
 * The remaining count is never shown to shoppers: a line is either purchasable
 * (no label) or it says why not.
 */

export type PurchaseStockSignal = {
  /** Whether add-to-cart may proceed for the selected line. */
  canPurchase: boolean;
  labelKind: "available" | "out_of_stock" | "select_option" | "shopify_unavailable";
};

export function purchaseStockSignal(input: {
  selectedVariant: { available: boolean } | null | undefined;
  purchasableVariantCount: number;
}): PurchaseStockSignal {
  const { selectedVariant, purchasableVariantCount } = input;

  if (purchasableVariantCount === 0) {
    return { canPurchase: false, labelKind: "shopify_unavailable" };
  }
  if (!selectedVariant) {
    return { canPurchase: false, labelKind: "select_option" };
  }
  return selectedVariant.available
    ? { canPurchase: true, labelKind: "available" }
    : { canPurchase: false, labelKind: "out_of_stock" };
}
