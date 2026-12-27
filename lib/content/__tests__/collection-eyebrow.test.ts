import { describe, expect, it } from "vitest";

import {
  formatCollectionEyebrow,
  shippedCollectionEyebrowLabel,
} from "@/lib/content/collection-eyebrow";
import en from "@/messages/en.json";
import es from "@/messages/es.json";
import fr from "@/messages/fr.json";
import itMessages from "@/messages/it.json";
import pt from "@/messages/pt.json";
import ru from "@/messages/ru.json";

describe("formatCollectionEyebrow", () => {
  it("localizes the Collection word for EN / PT / RU", () => {
    expect(formatCollectionEyebrow(2, shippedCollectionEyebrowLabel("en"))).toBe("Collection 02");
    expect(formatCollectionEyebrow(2, shippedCollectionEyebrowLabel("pt"))).toBe("Coleção 02");
    expect(formatCollectionEyebrow(2, shippedCollectionEyebrowLabel("ru"))).toBe("Коллекция 02");
  });

  it("localizes the Collection word for es / fr / it from shipped messages", () => {
    expect(shippedCollectionEyebrowLabel("es")).toBe(es.home.archive.collection);
    expect(shippedCollectionEyebrowLabel("fr")).toBe(fr.home.archive.collection);
    expect(shippedCollectionEyebrowLabel("it")).toBe(itMessages.home.archive.collection);
    expect(formatCollectionEyebrow(2, shippedCollectionEyebrowLabel("es"))).toBe(`${es.home.archive.collection} 02`);
    expect(formatCollectionEyebrow(2, shippedCollectionEyebrowLabel("fr"))).toBe(`${fr.home.archive.collection} 02`);
    expect(formatCollectionEyebrow(2, shippedCollectionEyebrowLabel("it"))).toBe(`${itMessages.home.archive.collection} 02`);
  });

  it("falls back to the bare label when sort order is missing", () => {
    expect(formatCollectionEyebrow(null, "Коллекция")).toBe("Коллекция");
    expect(formatCollectionEyebrow(0, "Collection")).toBe("Collection");
  });
});

describe("home.archive messages (PR #102)", () => {
  it("ships RU VIEW COLLECTION chrome", () => {
    expect(ru.home.archive.viewCollection).toBe("Смотреть коллекцию");
    expect(ru.home.archive.collectionNote).toBe("Заметка о коллекции");
    expect(ru.home.archive.edition).toBe("Выпуск");
    expect(en.home.archive.viewCollection).toBe("View collection");
  });
});

describe("product.continueExploring messages", () => {
  it("ships localized PDP footer chrome (no hardcoded EN leftovers)", () => {
    expect(en.product.continueExploring).toEqual({
      partOf: "Part of {name}",
      title: "Continue Exploring",
      backToShop: "Back to shop",
      archiveGhost: "ARCHIVE",
    });
    expect(ru.product.continueExploring).toEqual({
      partOf: "Часть коллекции {name}",
      title: "Продолжить знакомство",
      backToShop: "Назад в магазин",
      archiveGhost: "АРХИВ",
    });
  });
});

describe("storefront chrome i18n (home / a11y / brand)", () => {
  it("ships RU preferred chrome for material, skip, appearance, story, curated goods", () => {
    expect(ru.home.material.specimen).toBe("Образец / {symbol}");
    expect(ru.home.material.label).toBe("Материал {index}");
    expect(ru.home.finalCta.eyebrow).toBe("07 / Продолжить историю");
    expect(ru.a11y.skip).toBe("Перейти к основному содержанию");
    expect(ru.theme.appearance).toBe("Внешний вид");
    expect(ru.brand.curatedGoods).toBe("Украшения и аксессуары");
    expect(en.home.material.specimen).toBe("Specimen / {symbol}");
    expect(en.brand.curatedGoods).toBe("Jewellery & Accessories");
    expect(pt.brand.curatedGoods).toBe("Joalharia e acessórios");
  });
});
