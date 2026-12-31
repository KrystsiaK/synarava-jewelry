import { describe, expect, it } from "vitest";

import {
  mergeLocalizedSectionRecord,
  mergeMaterialLexicon,
  normalizePageTranslationContent,
  pageLocaleReadiness,
  resolvePageLocalizedCopy,
} from "@/lib/pages/localization";
import { resolveLexiconMaterials } from "@/lib/content/home-lexicon-section";

describe("page localization", () => {
  it("overlays locale-specific Collections callout fields", () => {
    expect(resolvePageLocalizedCopy({
      locale: "pt",
      pageSlug: "collections",
      source: {
        title: "Collections",
        excerpt: "",
        content: {
          eyebrow: "Synarava collections",
          secondaryTitle: "Browse by collection",
          body: "Explore.",
          calloutEyebrow: "Not sure where to start?",
          calloutHeading: "Browse everything in the shop",
          calloutCtaHref: "/shop",
          ctaLabel: "Shop all products",
          detailShopLabel: "Shop products",
          secondaryBody: "Explore collection",
        },
      },
      translation: {
        title: "Coleções",
        content: {
          eyebrow: "Coleções Synarava",
          secondaryTitle: "Navegar por coleção",
          body: "Explorar.",
          calloutEyebrow: "Não sabe por onde começar?",
          calloutHeading: "Ver tudo na loja",
          calloutCtaHref: "/shop",
          ctaLabel: "Ver todos os produtos",
          detailShopLabel: "Ver produtos",
          secondaryBody: "Explorar coleção",
        },
      },
    }).content).toMatchObject({
      eyebrow: "Coleções Synarava",
      secondaryTitle: "Navegar por coleção",
      body: "Explorar.",
      calloutEyebrow: "Não sabe por onde começar?",
      calloutHeading: "Ver tudo na loja",
      calloutCtaHref: "/shop",
      ctaLabel: "Ver todos os produtos",
      detailShopLabel: "Ver produtos",
      secondaryBody: "Explorar coleção",
    });
  });

  it("clears untranslated Collections card CTA so the locale dictionary can fill it", () => {
    expect(resolvePageLocalizedCopy({
      locale: "ru",
      pageSlug: "collections",
      source: {
        title: "Collections",
        excerpt: "",
        content: {
          secondaryBody: "Explore collection",
          heroOpeningLabel: "Opening world",
          detailShopLabel: "Shop products",
        },
      },
      translation: {
        title: "Коллекции",
        content: {},
      },
    }).content).toMatchObject({
      secondaryBody: "",
      heroOpeningLabel: "",
      detailShopLabel: "",
    });
  });

  it("keeps English secondaryBody on Home when the locale leaves it empty", () => {
    expect(resolvePageLocalizedCopy({
      locale: "pt",
      pageSlug: "home",
      source: {
        title: "Home",
        excerpt: "",
        content: { secondaryBody: "English follow-up." },
      },
      translation: {
        title: "Início",
        content: {},
      },
    }).content).toMatchObject({
      secondaryBody: "English follow-up.",
    });
  });

  it("validates and removes shared fields from normalized translation content", () => {
    expect(normalizePageTranslationContent({
      eyebrow: "Arquivo",
      body: "Corpo",
      heroImage: "/shared.webp",
      heroImageAlt: "Pérolas ao sol",
      ctaHref: "/shop",
      finalSecondaryCtaLabel: "Sobre nós",
      finalSecondaryCtaHref: "/about",
      materialLexicon: [{ name: "Pérolas", image: "/shared-pearl.webp", imageAlt: "Pérola de água doce" }],
    })).toEqual({
      eyebrow: "Arquivo",
      body: "Corpo",
      heroImageAlt: "Pérolas ao sol",
      finalSecondaryCtaLabel: "Sobre nós",
      finalSecondaryCtaHref: "/about",
      materialLexicon: [{ name: "Pérolas", imageAlt: "Pérola de água doce" }],
    });
  });

  it("overlays locale-specific Final secondary CTA fields", () => {
    expect(resolvePageLocalizedCopy({
      locale: "pt",
      source: {
        title: "Home",
        excerpt: "",
        content: {
          finalSecondaryCtaLabel: "About us",
          finalSecondaryCtaHref: "/about",
        },
      },
      translation: {
        title: "Início",
        content: {
          finalSecondaryCtaLabel: "Sobre nós",
          finalSecondaryCtaHref: "/collections",
        },
      },
    }).content).toMatchObject({
      finalSecondaryCtaLabel: "Sobre nós",
      finalSecondaryCtaHref: "/collections",
    });
  });

  it("prefers a normalized PT row and falls back field by field to English", () => {
    expect(resolvePageLocalizedCopy({
      locale: "pt",
      source: { title: "Home", excerpt: "English", content: { body: "English body", quote: "Keep me", heroImage: "/hero.webp" } },
      translation: { title: "Início", excerpt: "", content: { body: "Corpo", quote: "" } },
      legacyTranslation: { title: "Legado", excerpt: "Legado", body: "Legado" },
    })).toMatchObject({
      title: "Início",
      excerpt: "English",
      content: { body: "Corpo", quote: "Keep me", heroImage: "/hero.webp" },
    });
  });

  it("does not inherit EN home seoTitle/seoDescription onto PT (SEO-ADV-002)", () => {
    expect(resolvePageLocalizedCopy({
      locale: "pt",
      pageSlug: "home",
      source: {
        title: "Home",
        excerpt: "EN excerpt",
        seoTitle: "Jewellery & Accessories for Everyday Wear | Synarava",
        seoDescription: "English site description.",
        content: {},
      },
      translation: { title: "Início", excerpt: "", seoTitle: "", seoDescription: "", content: {} },
    })).toMatchObject({
      title: "Início",
      seoTitle: "",
      seoDescription: "",
    });
  });

  it("still inherits EN seoTitle for non-home pages when PT overlay is empty", () => {
    expect(resolvePageLocalizedCopy({
      locale: "pt",
      pageSlug: "about",
      source: {
        title: "About",
        seoTitle: "About | Synarava",
        seoDescription: "About EN.",
        content: {},
      },
      translation: { title: "Sobre", seoTitle: "", seoDescription: "", content: {} },
    })).toMatchObject({
      title: "Sobre",
      seoTitle: "About | Synarava",
      seoDescription: "About EN.",
    });
  });

  it("uses the legacy PT JSON only when no normalized row exists", () => {
    expect(resolvePageLocalizedCopy({
      locale: "pt",
      source: { title: "About", excerpt: "English", content: { body: "English body" } },
      translation: null,
      legacyTranslation: { title: "Sobre", excerpt: "Português", body: "Corpo" },
    })).toMatchObject({ title: "Sobre", excerpt: "Português", content: { body: "Corpo" } });
  });

  it("keeps material lexicon structure and images from EN while overlaying localized text", () => {
    const resolved = resolvePageLocalizedCopy({
      locale: "pt",
      source: {
        title: "Home",
        excerpt: "",
        content: {
          materialLexicon: [
            {
              name: "Freshwater pearl",
              category: "Organic",
              description: "Natural, irregular.",
              image: "/pearl.webp",
              imageAlt: "EN pearl alt",
              properties: "Natural, Soft",
            },
            {
              name: "Sterling silver",
              category: "Metal",
              description: "Bright alloy.",
              image: "/silver.webp",
              imageAlt: "EN silver alt",
              properties: "Bright",
            },
            {
              name: "Silk thread",
              category: "Fiber",
              description: "Hand-knotted.",
              image: "/silk.webp",
              properties: "Soft",
            },
          ],
        },
      },
      translation: {
        title: "Início",
        excerpt: "",
        content: {
          // Translation rows intentionally omit images (shared). A naive
          // whole-array replace would drop images and collapse the lexicon.
          materialLexicon: [
            { name: "Pérola de água doce", description: "Natural e irregular.", imageAlt: "PT pearl alt" },
            { name: "Prata de lei", category: "Metal", description: "" },
          ],
        },
      },
    });

    expect(resolved.content.materialLexicon).toEqual([
      {
        name: "Pérola de água doce",
        category: "Organic",
        description: "Natural e irregular.",
        image: "/pearl.webp",
        imageAlt: "PT pearl alt",
        properties: "Natural, Soft",
      },
      {
        name: "Prata de lei",
        category: "Metal",
        description: "Bright alloy.",
        image: "/silver.webp",
        imageAlt: "EN silver alt",
        properties: "Bright",
      },
      {
        name: "Silk thread",
        category: "Fiber",
        description: "Hand-knotted.",
        image: "/silk.webp",
        properties: "Soft",
      },
    ]);

    // Storefront gate must still see three specimens after locale resolve.
    expect(resolveLexiconMaterials({
      materialLexicon: resolved.content.materialLexicon as Array<{
        name?: string;
        category?: string;
        description?: string;
        image?: string;
        properties?: string;
      }>,
    })).toHaveLength(3);
  });

  it("does not let a partial PT legalSections map delete EN section keys", () => {
    const resolved = resolvePageLocalizedCopy({
      locale: "pt",
      source: {
        title: "Privacy",
        excerpt: "",
        content: {
          legalSections: {
            intro: { title: "Intro", body: "English intro" },
            cookies: { title: "Cookies", body: "English cookies" },
          },
        },
      },
      translation: {
        title: "Privacidade",
        excerpt: "",
        content: {
          legalSections: {
            intro: { title: "Introdução", body: "Introdução PT" },
          },
        },
      },
    });

    expect(resolved.content.legalSections).toEqual({
      intro: { title: "Introdução", body: "Introdução PT" },
      cookies: { title: "Cookies", body: "English cookies" },
    });
  });

  it("keeps EN section order when legalSections are stored as arrays", () => {
    const resolved = resolvePageLocalizedCopy({
      locale: "pt",
      source: {
        title: "Privacy",
        excerpt: "",
        content: {
          legalSections: [
            { id: "intro", label: "1. Intro", title: "Intro", body: "English intro" },
            { id: "cookies", label: "2. Cookies", title: "Cookies", body: "English cookies" },
          ],
        },
      },
      translation: {
        title: "Privacidade",
        excerpt: "",
        content: {
          legalSections: [
            { id: "intro", label: "1. Introdução", title: "Introdução", body: "Introdução PT" },
          ],
        },
      },
    });

    expect(resolved.content.legalSections).toEqual([
      { id: "intro", label: "1. Introdução", title: "Introdução", body: "Introdução PT" },
      { id: "cookies", label: "2. Cookies", title: "Cookies", body: "English cookies" },
    ]);
  });

  it("keeps an empty last-updated label empty so the dictionary can fill it", () => {
    const resolved = resolvePageLocalizedCopy({
      locale: "ru",
      source: {
        title: "Privacy",
        excerpt: "",
        content: {
          legalLastUpdated: "5 September 2026",
          legalLastUpdatedLabel: "Last updated",
        },
      },
      translation: {
        title: "Конфиденциальность",
        excerpt: "",
        content: { legalLastUpdated: "5 September 2026", legalLastUpdatedLabel: "" },
      },
    });

    expect(resolved.content.legalLastUpdated).toBe("5 September 2026");
    expect(resolved.content.legalLastUpdatedLabel).toBe("");
  });

  it("uses the locale last-updated label when the admin filled it", () => {
    const resolved = resolvePageLocalizedCopy({
      locale: "ru",
      source: {
        title: "Privacy",
        excerpt: "",
        content: { legalLastUpdatedLabel: "Last updated" },
      },
      translation: {
        title: "Конфиденциальность",
        excerpt: "",
        content: { legalLastUpdatedLabel: "Обновлено" },
      },
    });

    expect(resolved.content.legalLastUpdatedLabel).toBe("Обновлено");
  });
});

describe("mergeMaterialLexicon", () => {
  it("ignores translation-only extra rows (structure is source-owned)", () => {
    expect(mergeMaterialLexicon(
      [{ name: "One", image: "/1.webp", description: "A" }],
      [
        { name: "Uma", description: "A PT" },
        { name: "Extra should not appear", description: "X" },
      ],
    )).toEqual([{ name: "Uma", image: "/1.webp", description: "A PT", category: undefined, properties: undefined }]);
  });
});

describe("pageLocaleReadiness", () => {
  const published = { published: true };

  it("returns 0% when nothing is filled in English", () => {
    expect(pageLocaleReadiness({ slug: "journal", title: "", content: {} }, "pt", published).percent).toBe(0);
  });

  it("counts none, half, and all translated texts", () => {
    const page = {
      slug: "journal",
      title: "Journal",
      excerpt: "Hello",
      content: { eyebrow: "" },
      translations: [{ locale: "pt", title: "", excerpt: "", content: {} }],
    };
    expect(pageLocaleReadiness(page, "pt", published)).toMatchObject({ percent: 0, complete: false });

    const half = {
      ...page,
      translations: [{ locale: "pt", title: "Diário", excerpt: "", content: {} }],
    };
    expect(pageLocaleReadiness(half, "pt", published).percent).toBe(50);

    const all = {
      ...page,
      translations: [{ locale: "pt", title: "Diário", excerpt: "Olá", content: {} }],
    };
    expect(pageLocaleReadiness(all, "pt", published)).toMatchObject({ percent: 100, complete: true });
  });

  it("counts ordered section texts by id", () => {
    const page = {
      slug: "faq",
      title: "FAQ",
      content: {
        body: "Intro",
        serviceSections: [{ id: "ship", label: "Shipping", title: "When", body: "Soon" }],
      },
      translations: [{
        locale: "pt",
        title: "FAQ",
        content: {
          body: "Intro PT",
          serviceSections: [{ id: "ship", label: "Envio", title: "Quando", body: "" }],
        },
      }],
    };
    const readiness = pageLocaleReadiness(page, "pt", published);
    expect(readiness.complete).toBe(false);
    expect(readiness.missing).toContain("ship:body");
  });

  it("lets a collections page reach 100% without counting body", () => {
    const page = {
      slug: "collections",
      title: "Collections",
      excerpt: "Browse",
      content: {
        body: "Hidden body",
        eyebrow: "Synarava",
        secondaryTitle: "Browse by collection",
      },
      translations: [{
        locale: "pt",
        title: "Coleções",
        excerpt: "Explorar",
        content: {
          eyebrow: "Synarava",
          secondaryTitle: "Explorar coleções",
        },
      }],
    };
    expect(pageLocaleReadiness(page, "pt", published)).toMatchObject({ percent: 100, complete: true });
  });
});

describe("mergeLocalizedSectionRecord", () => {
  it("returns undefined when source is missing, and keeps empty arrays", () => {
    expect(mergeLocalizedSectionRecord(undefined, { a: { title: "X" } })).toBeUndefined();
    expect(mergeLocalizedSectionRecord([], { a: { title: "X" } })).toEqual([]);
  });
});
