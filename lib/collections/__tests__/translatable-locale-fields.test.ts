import { describe, expect, it } from "vitest";

import { COLLECTION_TRANSLATABLE_LOCALE_FIELDS } from "@/lib/collections/translatable-locale-fields";

describe("COLLECTION_TRANSLATABLE_LOCALE_FIELDS", () => {
  it("matches Save translation upsert columns and never localizedHandle/SEO", () => {
    expect(COLLECTION_TRANSLATABLE_LOCALE_FIELDS).toEqual(
      expect.arrayContaining([
        "name",
        "subtitle",
        "description",
        "manifesto",
        "searchSummary",
        "ctaLabel",
        "heroImageAlt",
        "storyTitle",
        "storyBody",
        "symbolismLabel",
        "symbolismTitle",
        "symbolismBody",
        "symbolismBody2",
      ]),
    );
    expect(COLLECTION_TRANSLATABLE_LOCALE_FIELDS).not.toContain("localizedHandle");
    expect(COLLECTION_TRANSLATABLE_LOCALE_FIELDS).not.toContain("sectionTitle");
    expect(COLLECTION_TRANSLATABLE_LOCALE_FIELDS).not.toContain("seoTitle");
    expect(COLLECTION_TRANSLATABLE_LOCALE_FIELDS).not.toContain("seoDescription");
  });
});
