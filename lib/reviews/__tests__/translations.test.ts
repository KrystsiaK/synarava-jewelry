import { describe, expect, it } from "vitest";

import {
  formatMissingReviewTranslationsError,
  isReviewTranslationFilled,
  missingReviewTranslationLocales,
  resolveReviewPublicCopy,
  reviewLanguage,
  reviewLocaleView,
  REVIEW_SITE_LOCALES,
} from "@/lib/reviews/translations";

describe("REVIEW_SITE_LOCALES", () => {
  it("matches product content locales (en/pt/ru)", () => {
    expect([...REVIEW_SITE_LOCALES]).toEqual(["en", "pt", "ru"]);
  });
});

describe("missingReviewTranslationLocales", () => {
  const original = { locale: "en", title: "Loved it", body: "Beautiful work." };

  it("lists every non-original site locale when no translations exist", () => {
    expect(missingReviewTranslationLocales(original, [])).toEqual(["pt", "ru"]);
  });

  it("ignores the original locale even if a translation row exists for it", () => {
    expect(
      missingReviewTranslationLocales(original, [
        { locale: "en", title: "x", body: "y" },
        { locale: "pt", title: "Adorei", body: "Trabalho belo." },
      ]),
    ).toEqual(["ru"]);
  });

  it("treats empty title or body as incomplete", () => {
    expect(
      missingReviewTranslationLocales(original, [
        { locale: "pt", title: "Adorei", body: "" },
        { locale: "ru", title: "", body: "Красиво." },
      ]),
    ).toEqual(["pt", "ru"]);
  });

  it("returns empty when all other locales are filled", () => {
    expect(
      missingReviewTranslationLocales(original, [
        { locale: "pt", title: "Adorei", body: "Trabalho belo." },
        { locale: "ru", title: "Понравилось", body: "Красивая работа." },
      ]),
    ).toEqual([]);
  });

  it("when original is pt, requires en and ru", () => {
    expect(
      missingReviewTranslationLocales(
        { locale: "pt", title: "Adorei", body: "Lindo." },
        [],
      ),
    ).toEqual(["en", "ru"]);
  });

  it("Draft es does not block when required list is Published-only", () => {
    expect(
      missingReviewTranslationLocales(
        original,
        [
          { locale: "pt", title: "Adorei", body: "Trabalho belo." },
          { locale: "ru", title: "Понравилось", body: "Красивая работа." },
        ],
        ["en", "pt", "ru"],
      ),
    ).toEqual([]);
  });

  it("Published es without es translation blocks", () => {
    expect(
      missingReviewTranslationLocales(
        original,
        [
          { locale: "pt", title: "Adorei", body: "Trabalho belo." },
          { locale: "ru", title: "Понравилось", body: "Красивая работа." },
        ],
        ["en", "pt", "ru", "es"],
      ),
    ).toEqual(["es"]);
  });
});

describe("formatMissingReviewTranslationsError", () => {
  it("uppercases locale codes for the admin message", () => {
    expect(formatMissingReviewTranslationsError(["pt", "ru"])).toBe(
      "Fill translations: PT, RU",
    );
  });
});

describe("resolveReviewPublicCopy", () => {
  const original = { locale: "en", title: "Loved it", body: "Beautiful work." };
  const translations = [
    { locale: "pt", title: "Adorei", body: "Trabalho belo." },
    { locale: "ru", title: "Понравилось", body: "Красивая работа." },
  ];

  it("returns the filled translation for the visitor locale", () => {
    expect(resolveReviewPublicCopy(original, translations, "pt")).toEqual({
      title: "Adorei",
      body: "Trabalho belo.",
    });
  });

  it("falls back to the original when the translation is missing", () => {
    expect(resolveReviewPublicCopy(original, [], "ru")).toEqual({
      title: "Loved it",
      body: "Beautiful work.",
    });
  });

  it("falls back field-by-field when only one side is filled", () => {
    expect(
      resolveReviewPublicCopy(
        original,
        [{ locale: "pt", title: "Adorei", body: "" }],
        "pt",
      ),
    ).toEqual({ title: "Adorei", body: "Beautiful work." });
  });

  it("uses the original for the original locale", () => {
    expect(resolveReviewPublicCopy(original, translations, "en")).toEqual({
      title: "Loved it",
      body: "Beautiful work.",
    });
  });
});

describe("isReviewTranslationFilled", () => {
  it("requires both title and body", () => {
    const original = { title: "Loved it" };
    expect(isReviewTranslationFilled({ locale: "pt", title: "A", body: "B" }, original)).toBe(true);
    expect(isReviewTranslationFilled({ locale: "pt", title: "A", body: "  " }, original)).toBe(false);
    expect(isReviewTranslationFilled({ locale: "pt", title: "", body: "B" }, original)).toBe(false);
  });

  it("does not ask for a title the buyer never wrote", () => {
    expect(isReviewTranslationFilled({ locale: "pt", title: "", body: "B" }, { title: " " })).toBe(true);
  });
});

describe("reviewLocaleView", () => {
  const russian = "Браслет очень понравился, ношу не снимая уже неделю.";
  const portuguese = "Gostei muito da pulseira, uso-a sem parar há uma semana.";
  const english = "I really liked the bracelet and wear it all the time.";
  /** Written in Russian on the Portuguese page. */
  const misfiled = {
    locale: "pt",
    localeConfirmed: false,
    title: "",
    body: russian,
    translations: [{ locale: "en", title: "", body: english }],
  };

  it("sees through a review filed under the wrong language", () => {
    expect(reviewLanguage(misfiled)).toBe("ru");
    expect(reviewLocaleView(misfiled, "pt")).toEqual({ state: "missing", shownIn: "ru" });
    expect(reviewLocaleView(misfiled, "ru")).toEqual({ state: "own", shownIn: "ru" });
    expect(reviewLocaleView(misfiled, "en")).toEqual({ state: "translated", shownIn: "en" });
  });

  it("obeys the admin's own choice over detection", () => {
    const confirmed = { ...misfiled, localeConfirmed: true };
    expect(reviewLanguage(confirmed)).toBe("pt");
    expect(reviewLocaleView(confirmed, "pt").state).toBe("own");
  });

  it("flags a translation stored in another language, or copied from the original", () => {
    const review = { ...misfiled, locale: "ru" };
    const withPt = (body: string) => ({ ...review, translations: [{ locale: "pt", title: "", body }] });
    expect(reviewLocaleView(withPt(english), "pt")).toEqual({ state: "wrong", shownIn: "en" });
    expect(reviewLocaleView(withPt(russian), "pt")).toEqual({ state: "missing", shownIn: "ru" });
    expect(reviewLocaleView(withPt(portuguese), "pt").state).toBe("translated");
  });
});
