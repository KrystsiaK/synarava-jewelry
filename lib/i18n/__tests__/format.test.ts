import { formatCurrency, localeTag, shopifyLanguage } from "@/lib/i18n/format";

describe("locale-aware commerce formatting", () => {
  it("formats EUR for English and Portuguese conventions", () => {
    expect(formatCurrency(12.5, "EUR", "en")).toBe("€12.50");
    expect(formatCurrency(12.5, "EUR", "pt")).toMatch(/12,50\s*€/);
    expect(formatCurrency(12.5, "EUR", "es")).toMatch(/12[,.]50/);
    expect(formatCurrency(12.5, "EUR", "it")).toMatch(/12[,.]50/);
    expect(formatCurrency(12.5, "EUR", "fr")).toMatch(/12[,.]50/);
  });

  it("maps storefront locales to regional and Shopify language codes", () => {
    expect(localeTag("en")).toBe("en-IE");
    expect(localeTag("pt")).toBe("pt-PT");
    expect(localeTag("es")).toBe("es-ES");
    expect(localeTag("it")).toBe("it-IT");
    expect(localeTag("fr")).toBe("fr-FR");
    expect(shopifyLanguage("en")).toBe("EN");
    expect(shopifyLanguage("pt")).toBe("PT_PT");
    expect(shopifyLanguage("es")).toBe("ES");
    expect(shopifyLanguage("it")).toBe("IT");
    expect(shopifyLanguage("fr")).toBe("FR");
  });
});
