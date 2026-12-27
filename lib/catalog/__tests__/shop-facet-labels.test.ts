import { describe, expect, it } from "vitest";

import {
  buildCharacteristicFacetLabelMap,
  buyerFacingTagNames,
  characteristicFacetLabel,
  isBuyerFacingTagName,
  JEWELRY_PASSPORT_VALUE_TRANSLATIONS,
  JEWELRY_TAXONOMY_VALUE_TRANSLATIONS,
  localizeShopFacetValue,
  resolvePdpCharacteristicDisplayValue,
} from "../shop-facet-labels";
import type { ProductCharacteristicValue } from "@/lib/products/characteristics";

const crystalPearl: ProductCharacteristicValue = {
  key: "material",
  label: "Primary material",
  group: "Materials & construction",
  valueType: "TEXT",
  textValue: "Crystal pearl",
  numberValue: null,
  booleanValue: null,
  unit: null,
  certificateUrl: null,
  sortOrder: 0,
};

describe("localizeShopFacetValue", () => {
  it("passes English through unchanged", () => {
    expect(localizeShopFacetValue("Brooches", "en")).toBe("Brooches");
  });

  it("localizes jewelry category / product-type leaves for RU and PT", () => {
    expect(localizeShopFacetValue("Brooches", "ru")).toBe("Броши");
    expect(localizeShopFacetValue("Necklaces", "ru")).toBe("Колье");
    expect(localizeShopFacetValue("Earrings", "pt")).toBe("Brincos");
    expect(localizeShopFacetValue("18K Gold PVD", "ru")).toBe("PVD золото 18K");
  });

  it("ships es/fr/it dictionaries with the same keys as pt", () => {
    const ptTaxonomyKeys = Object.keys(JEWELRY_TAXONOMY_VALUE_TRANSLATIONS.pt ?? {}).sort();
    const ptPassportKeys = Object.keys(JEWELRY_PASSPORT_VALUE_TRANSLATIONS.pt ?? {}).sort();
    expect(ptTaxonomyKeys.length).toBeGreaterThan(0);
    expect(ptPassportKeys.length).toBeGreaterThan(0);
    for (const locale of ["es", "fr", "it"] as const) {
      expect(Object.keys(JEWELRY_TAXONOMY_VALUE_TRANSLATIONS[locale] ?? {}).sort()).toEqual(ptTaxonomyKeys);
      expect(Object.keys(JEWELRY_PASSPORT_VALUE_TRANSLATIONS[locale] ?? {}).sort()).toEqual(ptPassportKeys);
    }
  });

  it("localizes catalog Shopify product types used on shop filters", () => {
    expect(localizeShopFacetValue("Bangle Bracelet", "ru")).toBe("Жёсткий браслет");
    expect(localizeShopFacetValue("Beaded Bracelet", "ru")).toBe("Браслет из бусин");
    expect(localizeShopFacetValue("Chain Bracelet", "pt")).toBe("Pulseira de corrente");
    expect(localizeShopFacetValue("Hoop Earrings", "ru")).toBe("Серьги-кольца");
  });

  it("localizes 304L material lines and matches dictionary case-insensitively", () => {
    expect(localizeShopFacetValue("304L stainless steel", "ru")).toBe("Нержавеющая сталь 304L");
    expect(localizeShopFacetValue("304l stainless steel", "ru")).toBe("Нержавеющая сталь 304L");
    expect(localizeShopFacetValue(
      "Acrylic beads / 304L stainless steel / jewellery beading wire",
      "ru",
    )).toBe("Акриловые бусины / Нержавеющая сталь 304L / Ювелирный тросик");
  });

  it("falls back to the English source when no map entry exists", () => {
    expect(localizeShopFacetValue("Custom Alloy X", "ru")).toBe("Custom Alloy X");
  });

  it("prefers DB overlays over the shipped dictionary", () => {
    const overlays = new Map([["Brooches", "Админ-броши"]]);
    expect(localizeShopFacetValue("Brooches", "ru", overlays)).toBe("Админ-броши");
  });
});

describe("characteristicFacetLabel", () => {
  it("prefers passport text overlays over the dictionary", () => {
    const overlays = new Map([["Pearl", "Речной жемчуг"]]);
    expect(characteristicFacetLabel("Pearl", "ru", overlays)).toBe("Речной жемчуг");
  });

  it("uses the jewelry dictionary when no overlay exists", () => {
    expect(characteristicFacetLabel("Pearl", "ru")).toBe("Жемчуг");
  });
});

describe("resolvePdpCharacteristicDisplayValue", () => {
  it("uses Shopify/Passport locale overlay before the jewelry dictionary", () => {
    expect(resolvePdpCharacteristicDisplayValue(
      crystalPearl,
      "ru",
      { material: "Культивированный жемчуг" },
    )).toBe("Культивированный жемчуг");
  });

  it("falls back to the shipped jewelry dictionary for common PDP spec values", () => {
    expect(resolvePdpCharacteristicDisplayValue(crystalPearl, "ru", {})).toBe("Хрустальный жемчуг");
    expect(resolvePdpCharacteristicDisplayValue({
      ...crystalPearl,
      key: "finish",
      label: "Finish",
      textValue: "18K Gold PVD",
    }, "pt", {})).toBe("PVD ouro 18K");
    expect(resolvePdpCharacteristicDisplayValue({
      ...crystalPearl,
      key: "color",
      label: "Color",
      textValue: "White / gold",
    }, "ru", {})).toBe("Белый / золото");
    expect(resolvePdpCharacteristicDisplayValue({
      ...crystalPearl,
      key: "metal",
      label: "Metal",
      textValue: "316L stainless steel",
    }, "ru", {})).toBe("Нержавеющая сталь 316L");
  });

  it("localizes slash-separated Shopify material lines part by part", () => {
    expect(resolvePdpCharacteristicDisplayValue({
      ...crystalPearl,
      textValue: "Artificial pearls / 316L stainless steel / Jewellery beading wire",
    }, "ru", {})).toBe(
      "Искусственный жемчуг / Нержавеющая сталь 316L / Ювелирный тросик",
    );
    expect(resolvePdpCharacteristicDisplayValue({
      ...crystalPearl,
      key: "finish",
      label: "Finish",
      textValue: "18K Gold PVD details",
    }, "ru", {})).toBe("PVD золото 18K");
  });

  it("leaves free-form care copy untouched when no overlay exists", () => {
    const care = "Avoid prolonged contact with water.";
    expect(resolvePdpCharacteristicDisplayValue({
      ...crystalPearl,
      key: "care_instructions",
      label: "Care instructions",
      group: "Care",
      textValue: care,
    }, "ru", {})).toBe(care);
  });
});

describe("buildCharacteristicFacetLabelMap", () => {
  it("maps EN textValue to the first locale overlay for that key", () => {
    const map = buildCharacteristicFacetLabelMap([
      { key: "material", textValue: "Pearl", details: { characteristics: { material: "Жемчуг" } } },
      { key: "material", textValue: "Pearl", details: { characteristics: { material: "Ignored second" } } },
      { key: "finish", textValue: "18K Gold PVD", details: { characteristics: { finish: "Золотое покрытие" } } },
    ], "material", "ru");
    expect(map.get("Pearl")).toBe("Жемчуг");
    expect(map.has("18K Gold PVD")).toBe(false);
  });
});

describe("buyerFacingTagNames", () => {
  it("drops SKU-like operational tags", () => {
    expect(isBuyerFacingTagName("JW-BROOCH-STEEL-GOLD-PVD-001")).toBe(false);
    expect(isBuyerFacingTagName("Heritage")).toBe(true);
    expect(buyerFacingTagNames([
      "JW-BROOCH-STEEL-GOLD-PVD-001",
      "Pearl",
      "aa-12-34",
    ])).toEqual(["Pearl"]);
  });

  it("drops SEO keyword tags that duplicate type / material vocabulary", () => {
    expect(isBuyerFacingTagName("304l stainless steel")).toBe(false);
    expect(isBuyerFacingTagName("bangle bracelet")).toBe(false);
    expect(isBuyerFacingTagName("synarava")).toBe(false);
    expect(isBuyerFacingTagName("everyday bracelet")).toBe(false);
    expect(buyerFacingTagNames([
      "304l stainless steel",
      "bangle bracelet",
      "Gift",
      "synarava",
    ])).toEqual(["Gift"]);
  });
});
