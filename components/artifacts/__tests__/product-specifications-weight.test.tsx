import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ProductSpecifications } from "@/components/artifacts/product-detail";
import { TranslationProvider } from "@/lib/i18n/context";

const row = (key: string, label: string, numberValue: number, unit: string) => ({
  key, label, group: "Dimensions & fit", valueType: "NUMBER", textValue: null, numberValue,
  booleanValue: null, unit, certificateUrl: null, sortOrder: 0,
});

function labels(withPiece: boolean) {
  const characteristics = [
    ...(withPiece ? [row("piece_weight", "Weight per piece", 1.2, "g")] : []),
    row("chain_length", "Chain length", 42, "cm"),
  ];
  const product = {
    characteristics,
    attributes: characteristics.map((item) => ({ label: item.label, value: `${item.numberValue} ${item.unit}` })),
    variantDetails: [{ weightGrams: 2.4 }],
    publicMetafields: [],
  };
  render(
    <TranslationProvider initialLocale="en">
      <ProductSpecifications product={product as never} />
    </TranslationProvider>,
  );
  return screen.getAllByRole("term").map((item) => item.textContent);
}

describe("ProductSpecifications weight rows", () => {
  it("shows weight per piece directly under the whole-product weight", () => {
    expect(labels(true)).toEqual(["Chain length", "Weight", "Weight per piece"]);
    expect(screen.getByText("1.2 g")).toBeInTheDocument();
  });

  it("shows no row when it is not filled in", () => {
    expect(labels(false)).toEqual(["Chain length", "Weight"]);
  });
});
