import { describe, expect, it } from "vitest";

import { COLLECTION_TRANSLATABLE_LOCALE_FIELDS } from "@/lib/collections/translatable-locale-fields";

describe("COLLECTION_TRANSLATABLE_LOCALE_FIELDS", () => {
  it("includes Save editor keys plus SEO and never localizedHandle", () => {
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
        "seoTitle",
        "seoDescription",
      ]),
    );
    expect(COLLECTION_TRANSLATABLE_LOCALE_FIELDS).not.toContain("localizedHandle");
    expect(COLLECTION_TRANSLATABLE_LOCALE_FIELDS).not.toContain("sectionTitle");
  });
});
