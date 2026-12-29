import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AdminProductListItem, AdminProductListPage } from "@/lib/admin/list-products-shared";
import type { CatalogConflictSignals } from "@/lib/shopify/catalog-conflict-signals";
import { parseAdminProductsListState } from "@/lib/admin/products-list-state";
import { resetListStateUrlPendingForTests } from "@/components/shared/list-state/use-list-state";

const mocks = vi.hoisted(() => ({
  fetch: vi.fn(),
  pushToast: vi.fn(),
  refresh: vi.fn(),
  push: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/products",
  useRouter: () => ({
    refresh: mocks.refresh,
    push: mocks.push,
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
  }),
}));

vi.mock("next/link", () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={typeof href === "string" ? href : "#"}>{children}</a>
  ),
}));

vi.mock("@/components/admin/shared/admin-toast", () => ({
  useAdminToast: () => ({ pushToast: mocks.pushToast }),
}));

vi.mock("@/app/admin/actions/sync", async () => {
  const { adminSyncActionMocks } = await import("@/test/mocks/admin-sync-actions");
  return { ...adminSyncActionMocks };
});

vi.mock("@/app/admin/actions/products", () => ({
  deleteProductAction: vi.fn(),
  updateProductStatusAction: vi.fn(),
}));

vi.mock("@/app/admin/actions/catalog-order", () => ({
  reorderCollectionProductAction: vi.fn(),
}));

vi.mock("@/app/admin/actions/history", () => ({
  getAdminRecordHistoryAction: vi.fn().mockResolvedValue({ history: [] }),
}));

vi.mock("@/components/admin/products/product-conflict-adapter", () => ({
  CatalogConflictWorkspace: ({ open }: { open: boolean }) => (
    open ? <div>Conflicts window</div> : null
  ),
}));

import { ProductsCms } from "@/components/admin/products/products-cms";

function listItem(overrides: Partial<AdminProductListItem> = {}): AdminProductListItem {
  return {
    id: "p-bracelet",
    name: "Bracelet",
    slug: "bracelet",
    sku: "B-1",
    status: "ACTIVE",
    visibility: "PUBLIC",
    priceCents: 1200,
    shopifyCategoryId: "cat-1",
    shopifyCategoryName: "Apparel & Accessories › Jewelry",
    shopifyProductId: null,
    syncStatus: "UNLINKED",
    lastSyncedAt: null,
    publishedAt: "2026-10-13T00:00:00.000Z",
    createdAt: "2026-10-13T00:00:00.000Z",
    updatedAt: "2026-10-13T00:00:00.000Z",
    conflictScore: 0,
    imageUrl: "https://example.com/bracelet.jpg",
    locales: [
      {
        code: "en",
        label: "English",
        percent: 100,
        complete: true,
        reviewed: true,
        syncStatus: null,
        missing: [],
      },
      {
        code: "pt",
        label: "Portuguese",
        percent: 100,
        complete: true,
        reviewed: true,
        syncStatus: "FAILED",
        missing: [],
      },
    ],
    collections: [],
    ...overrides,
  };
}

const emptySignals: CatalogConflictSignals = {
  state: "ready",
  totalCount: 2,
  checkedAt: null,
  products: {
    "p-bracelet": {
      shared: true,
      locales: [],
      leafCount: 2,
    },
  },
  recentlyUpdatedProducts: {},
};

const initialPage: AdminProductListPage = {
  nodes: [listItem()],
  hasNextPage: false,
  endCursor: null,
  totalCount: 12,
};

function renderCatalog(page: AdminProductListPage = initialPage) {
  return render(
    <ProductsCms
      initialPage={page}
      categories={[{ slug: "cat-1", name: "Jewelry" }]}
      tags={[{ id: "t1", name: "gold", slug: "gold" } as never]}
      collections={[]}
      initialListState={parseAdminProductsListState({})}
      initialConflictSignals={emptySignals}
    />,
  );
}

describe("ProductsCms catalog list", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    resetListStateUrlPendingForTests();
    window.history.replaceState(window.history.state, "", "/admin/products");
    mocks.fetch.mockResolvedValue({
      ok: true,
      json: async () => initialPage,
    });
    vi.stubGlobal("fetch", mocks.fetch);
  });

  it("changes the status param when a status tab is chosen", async () => {
    const user = userEvent.setup();
    renderCatalog();

    await user.click(screen.getByRole("tab", { name: "Published" }));

    await waitFor(() => {
      expect(window.location.search).toContain("status=PUBLISHED");
    });
    await waitFor(() => {
      expect(mocks.fetch).toHaveBeenCalledWith(
        expect.stringContaining("status=PUBLISHED"),
        expect.objectContaining({ cache: "no-store" }),
      );
    });
  });

  it("opens the conflicts window from the Conflicts control", async () => {
    const user = userEvent.setup();
    renderCatalog();

    expect(screen.queryByText("Conflicts window")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Conflicts/ }));
    expect(screen.getByText("Conflicts window")).toBeInTheDocument();
  });

  it("does not open the product when a row button is clicked", async () => {
    const user = userEvent.setup();
    renderCatalog();

    await user.click(screen.getByRole("button", { name: "Details" }));
    expect(mocks.push).not.toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "Bracelet" })).toHaveAttribute(
      "href",
      "/admin/products/p-bracelet",
    );
  });

  it("shows a FAILED locale even when the locale is 100% filled", () => {
    renderCatalog();

    const failed = screen.getByLabelText(/Portuguese translation 100%/i);
    expect(failed).toHaveAttribute("data-sync", "FAILED");
    expect(failed.querySelector("[data-icon='warning']")).not.toBeNull();
  });

  it("places the Shopify check status on the tabs row", () => {
    renderCatalog();

    const tabsRow = document.querySelector(".adm-catalog__tabs-row");
    expect(tabsRow).not.toBeNull();
    expect(tabsRow).toHaveTextContent("2 conflicts");
    expect(document.querySelector(".adm-catalog__title-row")).toHaveTextContent("2 conflicts");
  });

  it("keeps price, then status, then the conflict count", () => {
    renderCatalog();

    const commerce = document.querySelector(".adm-catalog-card__commerce");
    expect(commerce?.closest(".adm-catalog-card__footer")).not.toBeNull();
    expect(commerce).not.toBeNull();
    const labels = [...(commerce?.children ?? [])].map((node) => node.textContent?.trim());
    expect(labels[0]).toMatch(/EUR$/);
    expect(labels[1]).toBe("PUBLISHED");
    expect(labels[2]).toBe("2 conflicts");
  });

  it("renders the product photo and a placeholder when there is no photo", () => {
    const { unmount } = renderCatalog();
    expect(screen.getByRole("img", { name: "Bracelet" })).toHaveAttribute(
      "src",
      "https://example.com/bracelet.jpg",
    );
    unmount();

    renderCatalog({
      ...initialPage,
      nodes: [listItem({ imageUrl: null })],
    });
    expect(screen.queryByRole("img", { name: "Bracelet" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("No photo")).toBeInTheDocument();
  });
});
