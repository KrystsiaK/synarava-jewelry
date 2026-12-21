/**
 * Meta catalog content_ids for Shopify's Facebook & Instagram channel format:
 * `shopify_{country}_{productId}_{variantId}`.
 *
 * Official Meta Pixel docs require content_ids to match catalog item ids exactly:
 * https://developers.facebook.com/docs/meta-pixel/get-started/advantage-catalog-ads/
 * https://developers.facebook.com/documentation/meta-pixel/reference
 *
 * Shopify Help does not publish the string template; the Facebook & Instagram
 * sales channel is widely documented as `shopify_{marketCountry}_{productId}_{variantId}`
 * (often `US` in examples). The country segment is owner-confirmed against a real
 * Commerce Manager catalog id — keep it as ONE named constant, never scatter it.
 *
 * Fallback: catalog items are variant-level. Without a numeric variant id we return
 * null (callers omit the item / skip Meta) rather than invent a product-only id.
 */

export const META_CATALOG_COUNTRY_SEGMENT = "ZZ" as const;

export type MetaCatalogIdentity = {
  shopify_product_id?: string;
  shopify_variant_id?: string;
};

const NUMERIC_ID = /^\d+$/;

export function numericIdFromShopifyGid(gid: string): string | null {
  const match = /^gid:\/\/shopify\/(?:Product|ProductVariant)\/(\d+)$/.exec(gid.trim());
  return match?.[1] ?? null;
}

export function metaContentId(item: MetaCatalogIdentity): string | null {
  const productId = item.shopify_product_id?.trim();
  const variantId = item.shopify_variant_id?.trim();
  if (!productId || !variantId) return null;
  if (!NUMERIC_ID.test(productId) || !NUMERIC_ID.test(variantId)) return null;
  return `shopify_${META_CATALOG_COUNTRY_SEGMENT}_${productId}_${variantId}`;
}
