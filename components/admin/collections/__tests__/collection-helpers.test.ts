import { describe, expect, it } from "vitest";

import {
  collectionActionCopy,
  collectionStatusLabel,
  collectionToDraft,
  dirtyCollectionLocales,
  emptyCollectionDraft,
  generateCollectionCode,
  normalizeCollections,
  workflowStateFromCollection,
} from "@/components/admin/collections/collection-helpers";
import type { AdminCollection } from "@/components/admin/collections/collection-types";

function makeCollection(overrides: Partial<AdminCollection> = {}): AdminCollection {
  return {
    id: "collection-1",
    createdAt: new Date("2026-01-01"),
    updatedAt: new Date("2026-01-02"),
    name: "Wanderlust",
    slug: "wanderlust",
    code: null,
    subtitle: null,
    description: null,
    manifesto: null,
    searchSummary: null,
    ctaLabel: null,
    heroImageAlt: null,
    storyTitle: null,
    storyBody: null,
    seoTitle: null,
    seoDescription: null,
    symbolismLabel: null,
    symbolismTitle: null,
    symbolismBody: null,
    symbolismBody2: null,
    heroImageUrl: null,
    sortOrder: 0,
    status: "DRAFT",
    visibility: "PRIVATE",
    shopifyCollectionId: null,
    translations: [],
    ...overrides,
  };
}

describe("emptyCollectionDraft", () => {
  it("defaults to a blank draft in DRAFT state", () => {
    expect(emptyCollectionDraft()).toMatchObject({ name: "", slug: "", workflowState: "DRAFT" });
  });

  it("gives the PT locale draft blank fields and NOT_APPLICABLE sync status", () => {
    expect(emptyCollectionDraft(["pt"]).translations.pt).toEqual({
      localizedHandle: "", name: "", subtitle: "", description: "", manifesto: "", searchSummary: "",
      ctaLabel: "", heroImageAlt: "",
      storyTitle: "", storyBody: "",
      symbolismLabel: "", symbolismTitle: "", symbolismBody: "", symbolismBody2: "",
      reviewed: false, syncStatus: "NOT_APPLICABLE", syncError: "",
    });
  });
});

describe("generateCollectionCode", () => {
  it("returns an empty string for input with no letters or digits", () => {
    expect(generateCollectionCode("   ---   ")).toBe("");
  });

  it("builds a deterministic prefix+checksum code from two or more words", () => {
    const code = generateCollectionCode("Lava Heritage");
    expect(code).toBe(generateCollectionCode("Lava Heritage"));
    expect(code).toMatch(/^[A-Z0-9]{3,4}-\d{2}$/);
  });

  it("builds a code from a single word", () => {
    const code = generateCollectionCode("Wanderlust");
    expect(code).toMatch(/^[A-Z0-9]{3,4}-\d{2}$/);
  });
});

describe("normalizeCollections", () => {
  it("sorts by sortOrder, falling back to name", () => {
    const collections = [
      makeCollection({ name: "Beta", sortOrder: 2 }),
      makeCollection({ name: "Alpha", sortOrder: 1 }),
      makeCollection({ name: "Zeta", sortOrder: 1 }),
    ];
    expect(normalizeCollections(collections).map((item) => item.name)).toEqual(["Alpha", "Zeta", "Beta"]);
  });
});

describe("workflowStateFromCollection / collectionStatusLabel", () => {
  it("treats ACTIVE+PUBLIC as PUBLISHED and everything else as DRAFT", () => {
    expect(workflowStateFromCollection(makeCollection({ status: "ACTIVE", visibility: "PUBLIC" }))).toBe("PUBLISHED");
    expect(workflowStateFromCollection(makeCollection({ status: "ACTIVE", visibility: "PRIVATE" }))).toBe("DRAFT");
  });

  it("labels archived collections as ARCHIVED regardless of visibility", () => {
    expect(collectionStatusLabel(makeCollection({ status: "ARCHIVED", visibility: "PUBLIC" }))).toBe("ARCHIVED");
  });
});

describe("collectionToDraft", () => {
  it("maps null content fields to empty strings and fills a missing accent code", () => {
    const draft = collectionToDraft(makeCollection({ code: null, description: null, name: "Pendant Necklaces" }));
    expect(draft.code).toMatch(/^[A-Z0-9]{3,4}-\d{2}$/);
    expect(draft.description).toBe("");
  });

  it("maps the Portuguese translation into an independent locale draft", () => {
    const draft = collectionToDraft(makeCollection({
      translations: [{
        id: "translation-pt",
        locale: "pt",
        name: "Rituais da Terra",
        localizedHandle: null,
        subtitle: null,
        description: "Peças fundamentadas.",
        manifesto: null,
        storyTitle: null,
        storyBody: null,
        symbolismLabel: null,
        symbolismTitle: null,
        symbolismBody: null,
        symbolismBody2: null,
        searchSummary: null,
        ctaLabel: null,
        heroImageAlt: null,
        reviewStatus: "REVIEWED",
        syncStatus: "PENDING",
        syncError: null,
      }],
    }));

    expect(draft.translations.pt.name).toBe("Rituais da Terra");
    expect(draft.translations.pt.description).toBe("Peças fundamentadas.");
    expect(draft.translations.pt.reviewed).toBe(true);
    expect(draft.translations.pt.syncStatus).toBe("PENDING");
  });

  it("defaults the PT locale draft when no translation exists yet", () => {
    expect(collectionToDraft(makeCollection()).translations.pt).toMatchObject({ name: "", reviewed: false, syncStatus: "NOT_APPLICABLE" });
  });
});

describe("dirtyCollectionLocales", () => {
  it("names only the language that changed and counts shared fields as English", () => {
    const saved = collectionToDraft(makeCollection(), ["pt", "ru"]);
    expect([...dirtyCollectionLocales(structuredClone(saved), saved)]).toEqual([]);

    const translated = structuredClone(saved);
    translated.translations.pt.name = "Rituais";
    expect([...dirtyCollectionLocales(translated, saved)]).toEqual(["pt"]);

    expect([...dirtyCollectionLocales({ ...saved, slug: "other" }, saved)]).toEqual(["en"]);
  });
});

describe("collectionActionCopy", () => {
  it("returns danger tone for archive and delete", () => {
    const collection = makeCollection({ name: "Wanderlust" });
    expect(collectionActionCopy({ collection, action: "archive" }).tone).toBe("danger");
    expect(collectionActionCopy({ collection, action: "delete" }).tone).toBe("danger");
    expect(collectionActionCopy({ collection, action: "publish" }).title).toContain("Wanderlust");
  });

  it("warns that drafting cascades to member products locally", () => {
    const collection = makeCollection({ name: "Wanderlust" });
    expect(collectionActionCopy({ collection, action: "draft" }).description).toMatch(
      /product.*Draft locally/i,
    );
  });
});
