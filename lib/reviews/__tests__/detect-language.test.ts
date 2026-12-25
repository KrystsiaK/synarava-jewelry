import { describe, expect, it } from "vitest";

import { detectReviewLanguage } from "@/lib/reviews/detect-language";

describe("detectReviewLanguage", () => {
  it.each([
    ["en", "I really like it, and the colours are beautiful."],
    ["pt", "Muito bonito, adorei!"],
    ["ru", "Браслет очень понравился, ношу не снимая."],
    ["uk", "Дуже гарний браслет, він мені личить і подобається."],
    ["pl", "Bardzo ładna bransoletka! Jestem naprawdę zadowolony z zakupu."],
    ["es", "Me encanta el collar, es muy bonito y la calidad es excelente."],
    ["it", "Bellissimo bracciale, sono molto contenta. Grazie!"],
    ["fr", "Très beau collier, je suis ravie de la qualité. Merci !"],
    ["de", "Sehr schönes Armband, ich bin begeistert. Danke!"],
    ["nl", "Heel mooi armband, ik ben erg blij met het cadeau."],
  ])("recognises %s", (code, text) => {
    expect(detectReviewLanguage(text)).toBe(code);
  });

  it.each(["", "Super!", "5/5 👍", "Entrega rápida. Tudo excelente."])(
    "says nothing when unsure: %j",
    (text) => {
      expect(detectReviewLanguage(text)).toBeNull();
    },
  );
});
