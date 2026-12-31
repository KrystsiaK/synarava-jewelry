import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/app/admin/actions/pages", () => ({
  deletePageAction: vi.fn(),
  updatePageStatusAction: vi.fn(),
}));

import { PagesCms } from "@/components/admin/pages/pages-cms";
import type { SavedPagePayload } from "@/app/admin/actions/pages";
import type { CatalogConflictSignals } from "@/lib/shopify/catalog-conflict-signals";

function makePage(overrides: Partial<SavedPagePayload> = {}): SavedPagePayload {
  return {
    id: overrides.slug ?? "page-1",
    createdAt: new Date("2026-01-01"),
    updatedAt: new Date("2026-01-02"),
    slug: "journal",
    title: "Journal",
    excerpt: null,
    seoTitle: null,
    seoDescription: null,
    content: {},
    status: "PUBLISHED",
    visibility: "PUBLIC",
    shopifyPageId: null,
    shopifyHandle: null,
    translations: [],
    ...overrides,
  };
}

const signals: CatalogConflictSignals = {
  state: "ready",
  totalCount: 2,
  checkedAt: "2026-01-02T00:00:00.000Z",
  products: {
    shop: { shared: true, locales: [] },
  },
  recentlyUpdatedProducts: {},
};

describe("PagesCms", () => {
  it("groups pages and hides delete on protected pages", () => {
    render(
      <PagesCms
        pages={[
          makePage({ id: "home", slug: "home", title: "Welcome" }),
          makePage({ id: "about", slug: "about", title: "About" }),
          makePage({ id: "terms", slug: "terms-and-conditions", title: "Terms" }),
          makePage({ id: "journal", slug: "journal", title: "Journal" }),
        ]}
        initialConflictSignals={signals}
      />,
    );

    expect(screen.getByRole("heading", { name: "Shop" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "About and help" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Legal" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Your pages" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Home" })).toBeInTheDocument();

    const home = screen.getByRole("link", { name: "Home" }).closest(".adm-catalog-card");
    const journal = screen.getByRole("link", { name: "Journal" }).closest(".adm-catalog-card");
    expect(home?.querySelector('[aria-label="Delete"]')).toBeNull();
    expect(journal?.querySelector('[aria-label="Delete"]')).not.toBeNull();
  });

  it("filters by status and conflicts", async () => {
    const user = userEvent.setup();
    render(
      <PagesCms
        pages={[
          makePage({ id: "shop", slug: "shop", title: "Shop", status: "PUBLISHED", visibility: "PUBLIC" }),
          makePage({ id: "journal", slug: "journal", title: "Journal", status: "DRAFT", visibility: "PRIVATE" }),
        ]}
        initialConflictSignals={signals}
      />,
    );

    await user.click(screen.getByRole("tab", { name: "Draft" }));
    expect(screen.queryByRole("link", { name: "Shop" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Journal" })).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "All" }));
    await user.click(screen.getByRole("button", { name: /Conflicts/ }));
    expect(screen.getByRole("link", { name: "Shop" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Journal" })).not.toBeInTheDocument();
  });
});
