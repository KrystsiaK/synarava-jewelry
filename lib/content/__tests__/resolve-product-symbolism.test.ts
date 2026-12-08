import { describe, expect, it } from "vitest";

import { resolveProductSymbolism } from "@/lib/content/resolve-product-symbolism";

const productComplete = {
  symbolismLabel: "Product label",
  symbolismTitle: "Wood, Lava",
  symbolismBody: "Product body",
  symbolismBody2: "Product body 2",
};

const collectionComplete = {
  symbolismLabel: "Collection label",
  symbolismTitle: "Stone, Metal",
  symbolismBody: "Collection body",
  symbolismBody2: "Collection body 2",
};

const empty = {
  symbolismLabel: "",
  symbolismTitle: "",
  symbolismBody: "",
  symbolismBody2: "",
};

describe("resolveProductSymbolism", () => {
  it("uses all 4 product fields when the product set is complete", () => {
    expect(
      resolveProductSymbolism({
        hideSymbolism: false,
        product: productComplete,
        collection: collectionComplete,
      }),
    ).toEqual(productComplete);
  });

  it("falls back to the full collection set when the product has only 2 of 4 fields (no mix)", () => {
    const partialProduct = {
      symbolismLabel: "Product label",
      symbolismTitle: "Wood, Lava",
      symbolismBody: "",
      symbolismBody2: "",
    };

    const resolved = resolveProductSymbolism({
      hideSymbolism: false,
      product: partialProduct,
      collection: collectionComplete,
    });

    expect(resolved).toEqual(collectionComplete);
    expect(resolved.symbolismLabel).not.toBe(partialProduct.symbolismLabel);
    expect(resolved.symbolismTitle).not.toBe(partialProduct.symbolismTitle);
  });

  it("hides the section when hideSymbolism is true even if the collection is complete", () => {
    expect(
      resolveProductSymbolism({
        hideSymbolism: true,
        product: productComplete,
        collection: collectionComplete,
      }),
    ).toEqual(empty);
  });

  it("returns empty when nothing is filled", () => {
    expect(
      resolveProductSymbolism({
        hideSymbolism: false,
        product: empty,
        collection: empty,
      }),
    ).toEqual(empty);
  });
});
