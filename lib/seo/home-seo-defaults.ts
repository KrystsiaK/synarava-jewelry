/**
 * Shipped Home document-title / og:title defaults per locale.
 * Admin Pages → Home SEO title overrides these via PageTranslation.seoTitle.
 */
export const HOME_SEO_TITLE_BY_LOCALE = {
  en: "Jewellery & Accessories for Everyday Wear | Synarava",
  pt: "Joalharia e acessórios para todos os dias | Synarava",
  ru: "Украшения и аксессуары на каждый день | Synarava",
  es: "Joyería y accesorios para el día a día | Synarava",
  fr: "Bijoux et accessoires pour le quotidien | Synarava",
  it: "Gioielli e accessori per ogni giorno | Synarava",
} as const;

/** Header/footer wordmark second line (`brand.curatedGoods`). */
export const HEADER_UNDER_LOGO_BY_LOCALE = {
  en: "Jewellery & Accessories",
  pt: "Joalharia e acessórios",
  ru: "Украшения и аксессуары",
  es: "Joyería y accesorios",
  fr: "Bijoux et accessoires",
  it: "Gioielli e accessori",
} as const;
