import { describe, expect, it } from "vitest";

import {
  COLLECTION_COMMERCE_FIELDS,
  PRODUCT_COMMERCE_FIELDS,
  SHOP_COMMERCE_FIELDS,
  affectsSiteForConflictField,
} from "@/lib/sync/field-registry";

describe("affectsSite field contract", () => {
  it("every registry field declares affectsSite as boolean", () => {
    for (const registry of [PRODUCT_COMMERCE_FIELDS, COLLECTION_COMMERCE_FIELDS, SHOP_COMMERCE_FIELDS]) {
      for (const field of registry) {
        expect(typeof field.affectsSite, field.contractKey).toBe("boolean");
      }
    }
  });

  it("marks Shopify-only admin/sync fields as not affecting the site", () => {
    const expectedFalse = [
      "taxable",
      "inventoryItemId",
      "requiresShipping",
      "unitCost",
      "harmonizedSystemCode",
      "note",
    ];
    for (const key of expectedFalse) {
      const field = PRODUCT_COMMERCE_FIELDS.find((entry) => entry.key === key);
      expect(field, key).toBeTruthy();
      expect(field!.affectsSite, key).toBe(false);
    }
  });

  it("publications affects the site via Online Store → visibility", () => {
    const field = PRODUCT_COMMERCE_FIELDS.find((entry) => entry.key === "publications");
    expect(field?.affectsSite).toBe(true);
  });

  it("hideSymbolism affects the site via resolveProductSymbolism", () => {
    const field = PRODUCT_COMMERCE_FIELDS.find((entry) => entry.key === "hideSymbolism");
    expect(field?.affectsSite).toBe(true);
  });

  it("resolves conflict rows by contractKey / label / presence", () => {
    expect(affectsSiteForConflictField({
      origin: "COMMERCE",
      contractKey: "unitCost",
      label: "Cost",
    })).toBe(false);
    expect(affectsSiteForConflictField({
      origin: "COMMERCE",
      label: "Price",
    })).toBe(true);
    expect(affectsSiteForConflictField({
      origin: "PRESENCE",
      label: "Product exists only in Synarava",
    })).toBe(true);
  });
});
