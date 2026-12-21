import { describe, expect, it } from "vitest";

import {
  META_CATALOG_COUNTRY_SEGMENT,
  metaContentId,
  numericIdFromShopifyGid,
} from "../meta-content-id";

describe("metaContentId", () => {
  it("builds Shopify Facebook & Instagram catalog IDs with the country segment constant", () => {
    expect(META_CATALOG_COUNTRY_SEGMENT).toBe("ZZ");
    expect(
      metaContentId({
        shopify_product_id: "7012345",
        shopify_variant_id: "40123456789",
      }),
    ).toBe(`shopify_${META_CATALOG_COUNTRY_SEGMENT}_7012345_40123456789`);
  });

  it("returns null when the variant ID is missing (no product-only fallback)", () => {
    expect(
      metaContentId({
        shopify_product_id: "7012345",
      }),
    ).toBeNull();
    expect(
      metaContentId({
        shopify_product_id: "7012345",
        shopify_variant_id: undefined,
      }),
    ).toBeNull();
  });

  it("returns null for non-numeric Shopify IDs", () => {
    expect(
      metaContentId({
        shopify_product_id: "gid://shopify/Product/1",
        shopify_variant_id: "2",
      }),
    ).toBeNull();
  });
});

describe("numericIdFromShopifyGid", () => {
  it("parses Product and ProductVariant GIDs", () => {
    expect(numericIdFromShopifyGid("gid://shopify/Product/7012345")).toBe("7012345");
    expect(numericIdFromShopifyGid("gid://shopify/ProductVariant/40123456789")).toBe(
      "40123456789",
    );
    expect(numericIdFromShopifyGid("gid://shopify/Cart/1")).toBeNull();
    expect(numericIdFromShopifyGid("7012345")).toBeNull();
  });
});
