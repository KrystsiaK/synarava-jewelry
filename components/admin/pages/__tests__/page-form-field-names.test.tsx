import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/admin/actions/pages", () => ({
  savePageAction: vi.fn(),
}));
vi.mock("@/app/admin/actions/storefront-href", () => ({
  searchStorefrontHrefsAction: vi.fn(async () => ({ segments: [] })),
}));

import { PageEditor } from "@/components/admin/pages/page-editor-form";
import type { SavedPagePayload } from "@/app/admin/actions/pages";
import fieldNames from "@/components/admin/pages/__tests__/page-form-field-names.json";

function makePage(overrides: Partial<SavedPagePayload> = {}): SavedPagePayload {
  return {
    id: "page-1",
    createdAt: new Date("2026-01-01"),
    updatedAt: new Date("2026-01-02"),
    slug: "journal",
    title: "Journal",
    excerpt: "A short excerpt.",
    seoTitle: null,
    seoDescription: null,
    content: { body: "Body copy." },
    status: "DRAFT",
    visibility: "PRIVATE",
    shopifyPageId: null,
    shopifyHandle: null,
    translations: [],
    ...overrides,
  };
}

async function closeAllCards(container: HTMLElement) {
  const user = userEvent.setup();
  const toggles = [...container.querySelectorAll<HTMLButtonElement>('[aria-expanded="true"]')];
  for (const toggle of toggles) {
    await user.click(toggle);
  }
}

function submittedNames(container: HTMLElement) {
  const form = container.querySelector("form");
  if (!form) throw new Error("no form");
  return [...new Set([...new FormData(form).keys()])].sort();
}

const CASES: Array<[keyof typeof fieldNames, SavedPagePayload]> = [
  ["home", makePage({ slug: "home", title: "Home", content: { editProductIds: ["a", "b", "c", "d"] } })],
  ["shop", makePage({ slug: "shop", title: "Shop" })],
  ["collections", makePage({ slug: "collections", title: "Collections", content: { archiveCollectionIds: ["col-a"] } })],
  ["about", makePage({ slug: "about", title: "About" })],
  ["terms", makePage({ slug: "terms-and-conditions", title: "Terms" })],
  ["faq", makePage({ slug: "faq", title: "FAQ" })],
  ["custom", makePage({ slug: "journal", title: "Journal" })],
];

describe("PageEditor submitted field names", () => {
  it.each(CASES)("keeps every %s field name with all cards closed", async (label, page) => {
    const view = render(
      <PageEditor
        page={page}
        productOptions={[{ id: "a", title: "A", slug: "a" }]}
        collectionOptions={[{ id: "col-a", title: "Axis", slug: "axis" }]}
      />,
    );
    await closeAllCards(view.container);
    expect(submittedNames(view.container)).toEqual(fieldNames[label]);
    view.unmount();
  });
});
