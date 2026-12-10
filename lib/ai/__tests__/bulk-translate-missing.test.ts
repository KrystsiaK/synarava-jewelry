import { describe, expect, it } from "vitest";

import {
  emptyBulkTranslateJob,
  mergeMissingLocaleFields,
  missingLocaleFieldKeys,
  parseBulkTranslateJob,
} from "@/lib/ai/bulk-translate-missing";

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
});

describe("parseBulkTranslateJob", () => {
  it("round-trips a running job", () => {
    const job = emptyBulkTranslateJob("COLLECTION", "it");
    expect(parseBulkTranslateJob(job)).toEqual(job);
    expect(parseBulkTranslateJob(null)).toBeNull();
  });
});
