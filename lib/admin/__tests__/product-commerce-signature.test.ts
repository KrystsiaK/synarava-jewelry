import { describe, expect, it } from "vitest";

import { productCommerceSignature } from "@/lib/admin/product-commerce-signature";

function product(shopifyCategoryId: string | null) {
  return {
    name: "Lava Ring",
    slug: "lava-ring",
    description: null,
    imageUrl: null,
    shopifyCategoryId,
    media: [],
    status: "DRAFT" as const,
    visibility: "PRIVATE" as const,
    sku: "RING-1",
    priceCents: 12000,
    variants: [],
    tags: [],
    characteristics: [],
  };
}

describe("productCommerceSignature", () => {
  it("treats a Shopify taxonomy category change as a commerce change", () => {
    expect(productCommerceSignature(product("gid://shopify/TaxonomyCategory/aa-1"))).not.toBe(
      productCommerceSignature(product("gid://shopify/TaxonomyCategory/aa-2")),
    );
  });

  it("does not ask for a Push when only weight per piece changes", () => {
    const row = (key: string, numberValue: number) => ({
      ...product("gid://shopify/TaxonomyCategory/aa-1"),
      characteristics: [{
        key, valueType: "NUMBER" as const, textValue: null, numberValue, booleanValue: null, certificateUrl: null,
      }],
    });
    expect(productCommerceSignature(row("piece_weight", 1.2)))
      .toBe(productCommerceSignature(row("piece_weight", 1.3)));
    expect(productCommerceSignature(row("chain_length", 40)))
      .not.toBe(productCommerceSignature(row("chain_length", 42)));
  });
});
