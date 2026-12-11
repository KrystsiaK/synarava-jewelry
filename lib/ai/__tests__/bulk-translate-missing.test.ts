import { describe, expect, it } from "vitest";

import {
  emptyBulkTranslateJob,
  isBulkTranslateJobLocked,
  mergeMissingLocaleFields,
  missingLocaleFieldKeys,
  parseBulkTranslateJob,
} from "@/lib/ai/bulk-translate-missing";
import {
  buildCollectionLocaleTranslationRow,
  buildPageLocaleTranslationRow,
  buildProductLocaleTranslationRow,
  detailsJsonFromFlatLocaleFields,
} from "@/lib/admin/locale-translation-upsert";
import { COLLECTION_TRANSLATABLE_LOCALE_FIELDS } from "@/lib/collections/translatable-locale-fields";
import { PAGE_TRANSLATABLE_LOCALE_FIELDS } from "@/lib/pages/translatable-locale-fields";
import { AI_FIELDS } from "@/lib/ai/product-content/contract";

describe("mergeMissingLocaleFields", () => {
  it("fills empty fields and never overwrites filled ones", () => {
    const { next, wroteKeys, skippedKeys } = mergeMissingLocaleFields(
      {
        title: "Anillo",
        description: "",
        seoTitle: "  ",
        localizedHandle: "anillo-lava",
      },
      {
        title: "SHOULD NOT APPLY",
        description: "Descripción nueva",
        seoTitle: "SEO nuevo",
        localizedHandle: "should-never-write",
      },
    );

    expect(next.title).toBe("Anillo");
    expect(next.description).toBe("Descripción nueva");
    expect(next.seoTitle).toBe("SEO nuevo");
    expect(next.localizedHandle).toBe("anillo-lava");
    expect(wroteKeys.sort()).toEqual(["description", "seoTitle"]);
    expect(skippedKeys).toEqual(expect.arrayContaining(["title", "localizedHandle"]));
  });

  it("fills empty product details keys without overwriting filled ones", () => {
    const { next, wroteKeys } = mergeMissingLocaleFields(
      {
        materialsTitle: "Materiales",
        materialBody1: "",
        processTitle: "  ",
      },
      {
        materialsTitle: "SHOULD NOT",
        materialBody1: "Cuerpo nuevo",
        processTitle: "Proceso",
      },
    );
    expect(next.materialsTitle).toBe("Materiales");
    expect(next.materialBody1).toBe("Cuerpo nuevo");
    expect(next.processTitle).toBe("Proceso");
    expect(wroteKeys.sort()).toEqual(["materialBody1", "processTitle"]);
  });

  it("fills empty page content body without overwriting title", () => {
    const { next, wroteKeys } = mergeMissingLocaleFields(
      { title: "Envíos", body: "", excerpt: "" },
      { title: "NO", body: "Texto principal", excerpt: "Resumen" },
    );
    expect(next.title).toBe("Envíos");
    expect(next.body).toBe("Texto principal");
    expect(next.excerpt).toBe("Resumen");
    expect(wroteKeys.sort()).toEqual(["body", "excerpt"]);
  });

  it("fills empty collection manifesto without overwriting name", () => {
    const { next, wroteKeys } = mergeMissingLocaleFields(
      { name: "Lava", manifesto: "" },
      { name: "NO", manifesto: "Manifesto ES" },
    );
    expect(next.name).toBe("Lava");
    expect(next.manifesto).toBe("Manifesto ES");
    expect(wroteKeys).toEqual(["manifesto"]);
  });

  it("continues after one entity failure shape (job accumulates failed ids)", () => {
    const job = emptyBulkTranslateJob("PRODUCT", "es");
    const afterFail = {
      ...job,
      processed: job.processed + 1,
      failed: [...job.failed, { id: "prod_bad", error: "provider_error" }],
      updatedAt: new Date().toISOString(),
    };
    const afterOk = {
      ...afterFail,
      processed: afterFail.processed + 1,
      succeeded: afterFail.succeeded + 1,
      cursor: "prod_ok",
    };
    expect(afterOk.failed).toEqual([{ id: "prod_bad", error: "provider_error" }]);
    expect(afterOk.succeeded).toBe(1);
    expect(afterOk.cursor).toBe("prod_ok");
  });
});

describe("missingLocaleFieldKeys", () => {
  it("lists only empty target fields that have source text", () => {
    expect(
      missingLocaleFieldKeys(
        { title: "Ring", description: "Body", seoTitle: "" },
        { title: "Anillo", description: "" },
        ["title", "description", "seoTitle", "localizedHandle"],
      ),
    ).toEqual(["description"]);
  });

  it("uses product AI_FIELDS inventory including details keys", () => {
    expect(AI_FIELDS).toEqual(expect.arrayContaining(["title", "materialsTitle", "materialBody1"]));
    expect(
      missingLocaleFieldKeys(
        { materialsTitle: "Materials", materialBody1: "Gold story" },
        { materialsTitle: "Materiales", materialBody1: "" },
        AI_FIELDS,
      ),
    ).toEqual(["materialBody1"]);
  });

  it("uses collection registry keys and page content body", () => {
    expect(COLLECTION_TRANSLATABLE_LOCALE_FIELDS).toEqual(
      expect.arrayContaining(["name", "manifesto", "storyBody"]),
    );
    expect(PAGE_TRANSLATABLE_LOCALE_FIELDS).toEqual(
      expect.arrayContaining(["title", "body", "excerpt"]),
    );
    expect(
      missingLocaleFieldKeys(
        { body: "Shipping policy" },
        { body: "" },
        PAGE_TRANSLATABLE_LOCALE_FIELDS,
      ),
    ).toEqual(["body"]);
  });
});

describe("parseBulkTranslateJob", () => {
  it("round-trips a running job", () => {
    const job = emptyBulkTranslateJob("COLLECTION", "it");
    expect(parseBulkTranslateJob(job)).toEqual(job);
    expect(parseBulkTranslateJob(null)).toBeNull();
  });
});

describe("isBulkTranslateJobLocked", () => {
  it("locks a running job updated less than 2 minutes ago", () => {
    const now = Date.parse("2026-12-10T22:00:00.000Z");
    const job = {
      ...emptyBulkTranslateJob("PRODUCT", "es"),
      status: "running" as const,
      updatedAt: new Date(now - 60_000).toISOString(),
    };
    expect(isBulkTranslateJobLocked(job, now)).toBe(true);
  });

  it("allows a second tick after the lock window", () => {
    const now = Date.parse("2026-12-10T22:00:00.000Z");
    const job = {
      ...emptyBulkTranslateJob("PRODUCT", "es"),
      status: "running" as const,
      updatedAt: new Date(now - 3 * 60_000).toISOString(),
    };
    expect(isBulkTranslateJobLocked(job, now)).toBe(false);
  });

  it("does not lock done jobs", () => {
    const job = {
      ...emptyBulkTranslateJob("PAGE", "fr"),
      status: "done" as const,
      updatedAt: new Date().toISOString(),
    };
    expect(isBulkTranslateJobLocked(job)).toBe(false);
  });
});

describe("Save/bulk locale upsert contentHash parity", () => {
  it("matches for the same product/collection/page input", () => {
    const fields = {
      title: "Anillo", shortDescription: "<p>B</p>", description: "<p>D</p>",
      materialLine: "Oro", seoTitle: "S", seoDescription: "<p>S</p>",
    };
    const flat = { ...fields, materialsTitle: "M", materialTitle1: "Oro", materialBody1: "<p>X</p>" };
    const details = detailsJsonFromFlatLocaleFields(flat, null);
    const base = {
      fields, details, previous: null, hasShopifyLink: false, sourceTranslationChanged: false,
    };
    expect(buildProductLocaleTranslationRow(base).contentHash).toBe(
      buildProductLocaleTranslationRow({ ...base, fields: { ...fields }, details: { ...details as object } }).contentHash,
    );

    const cFields = {
      name: "Lava", subtitle: "", description: "<p>D</p>", manifesto: "", storyTitle: "",
      storyBody: "", searchSummary: "", ctaLabel: "", heroImageAlt: "", symbolismLabel: "",
      symbolismTitle: "", symbolismBody: "", symbolismBody2: "", localizedHandle: "lava-es",
    };
    const cHash = buildCollectionLocaleTranslationRow({ fields: cFields, fallbackName: "EN" }).contentHash;
    expect(buildCollectionLocaleTranslationRow({ fields: { ...cFields }, fallbackName: "EN" }).contentHash).toBe(cHash);

    const pFields = { title: "Envíos", excerpt: "E", seoTitle: "S", seoDescription: "D" };
    const content = { body: "<p>B</p>" };
    const pHash = buildPageLocaleTranslationRow({
      fields: pFields, localizedHandle: null, content, fallbackTitle: "EN", hasShopifyLink: true,
    }).contentHash;
    expect(buildPageLocaleTranslationRow({
      fields: { ...pFields }, localizedHandle: null, content: { ...content },
      fallbackTitle: "EN", hasShopifyLink: true,
    }).contentHash).toBe(pHash);

    const prev = {
      title: "Ring", description: "Desc", seoTitle: "", seoDescription: "",
      syncStatus: "SYNCED" as const, localizedHandle: null,
    };
    const pf = {
      title: "Ring", shortDescription: "S", description: "Desc",
      materialLine: "", seoTitle: "", seoDescription: "",
    };
    expect(buildProductLocaleTranslationRow({
      fields: pf, details: {}, previous: prev, hasShopifyLink: true, sourceTranslationChanged: false,
    }).syncStatus).toBe("SYNCED");
    expect(buildProductLocaleTranslationRow({
      fields: pf, details: {}, previous: prev, hasShopifyLink: true, sourceTranslationChanged: true,
    }).syncStatus).toBe("PENDING");
  });
});
