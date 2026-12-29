import { StrictMode } from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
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

function renderCatalog(
  page: AdminProductListPage = initialPage,
  options: {
    listState?: ReturnType<typeof parseAdminProductsListState>;
    signals?: CatalogConflictSignals;
    collections?: { id: string; slug: string; name: string; isStorefrontDefault: boolean; shopifyCollectionId: string | null; status: "ACTIVE"; visibility: "PUBLIC" }[];
  } = {},
) {
  return render(
    <ProductsCms
      initialPage={page}
      categories={[{ slug: "cat-1", name: "Jewelry" }]}
      tags={[{ id: "t1", name: "gold", slug: "gold" } as never]}
      collections={options.collections ?? []}
      initialListState={options.listState ?? parseAdminProductsListState({})}
      initialConflictSignals={options.signals ?? emptySignals}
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

  it("does not scroll the list on first paint, including Strict Mode remount", () => {
    const scrollIntoView = vi.fn();
    HTMLElement.prototype.scrollIntoView = scrollIntoView;

    render(
      <StrictMode>
        <ProductsCms
          initialPage={initialPage}
          categories={[{ slug: "cat-1", name: "Jewelry" }]}
          tags={[{ id: "t1", name: "gold", slug: "gold" } as never]}
          collections={[]}
          initialListState={parseAdminProductsListState({})}
          initialConflictSignals={emptySignals}
        />
      </StrictMode>,
    );

    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("scrolls the list start into view after a status tab change", async () => {
    const scrollIntoView = vi.fn();
    HTMLElement.prototype.scrollIntoView = scrollIntoView;
    const user = userEvent.setup();
    renderCatalog();

    await user.click(screen.getByRole("tab", { name: "Published" }));

    await waitFor(() => {
      expect(scrollIntoView).toHaveBeenCalledWith({ block: "start" });
    });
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
    expect(labels[1]).toBe("Published");
    expect(labels[2]).toBe("2 conflicts");
    expect(commerce?.querySelector("[data-component='AdminStatusBadge']")).toBeNull();
    expect(commerce?.querySelector(".adm-catalog-card__status")).toHaveAttribute("data-status", "PUBLISHED");
  });

  it("shows catalog status as plain text for every workflow state", () => {
    renderCatalog({
      ...initialPage,
      nodes: [
        listItem({ id: "p-published", name: "Published piece", status: "ACTIVE", visibility: "PUBLIC" }),
        listItem({ id: "p-draft", name: "Draft piece", status: "DRAFT", visibility: "PRIVATE" }),
        listItem({ id: "p-unlisted", name: "Unlisted piece", status: "UNLISTED", visibility: "PRIVATE" }),
        listItem({ id: "p-archived", name: "Archived piece", status: "ARCHIVED", visibility: "PRIVATE" }),
      ],
    });

    const statuses = [...document.querySelectorAll(".adm-catalog-card__status")].map((node) => node.textContent);
    expect(statuses).toEqual(["Published", "Draft", "Unlisted", "Archived"]);
    expect(screen.getByText("Published", { selector: ".adm-catalog-card__status" })).toHaveAttribute("data-status", "PUBLISHED");
    expect(screen.getByText("Draft", { selector: ".adm-catalog-card__status" })).toHaveAttribute("data-status", "DRAFT");
    expect(screen.getByText("Unlisted", { selector: ".adm-catalog-card__status" })).toHaveAttribute("data-status", "UNLISTED");
    expect(screen.getByText("Archived", { selector: ".adm-catalog-card__status" })).toHaveAttribute("data-status", "ARCHIVED");
    expect(document.querySelector("[data-component='AdminStatusBadge']")).toBeNull();
  });

  it("marks a row conflict count with the shared conflict icon", () => {
    renderCatalog();

    const conflicts = screen.getByRole("button", { name: "2 conflicts" });
    expect(conflicts.querySelector("[data-icon='arrowsLeftRight'], svg")).not.toBeNull();
    expect(conflicts).toHaveClass("adm-catalog-card__conflicts");
  });

  it("renders Clear as a catalog text action", () => {
    renderCatalog();

    expect(screen.getByRole("button", { name: "Clear" })).toHaveClass("adm-catalog__clear");
  });

  it("renders the product photo and a placeholder when there is no photo", () => {
    const { unmount } = renderCatalog();
    const photo = screen.getByRole("img", { name: "Bracelet" });
    expect(photo).toHaveAttribute("src", "https://example.com/bracelet.jpg");
    expect(photo).toHaveAttribute("loading", "lazy");
    unmount();

    renderCatalog({
      ...initialPage,
      nodes: [listItem({ imageUrl: null })],
    });
    expect(screen.queryByRole("img", { name: "Bracelet" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("No photo")).toBeInTheDocument();
  });

  it("adds width=264 to Shopify CDN photos and keeps the version param", () => {
    renderCatalog({
      ...initialPage,
      nodes: [listItem({ imageUrl: "https://cdn.shopify.com/s/files/1/bracelet.jpg?v=1710000000" })],
    });

    const photo = screen.getByRole("img", { name: "Bracelet" });
    const src = new URL(photo.getAttribute("src") ?? "");
    expect(src.searchParams.get("width")).toBe("264");
    expect(src.searchParams.get("v")).toBe("1710000000");
    expect(photo).toHaveAttribute("loading", "lazy");
  });

  it("hides the conflicts dot when the conflict count is 0", () => {
    renderCatalog(initialPage, {
      signals: { ...emptySignals, totalCount: 0, products: {} },
    });

    expect(document.querySelector(".adm-catalog__conflicts-dot")).toBeNull();
  });

  it("shows the conflicts dot when the conflict count is above 0", () => {
    renderCatalog();

    expect(document.querySelector(".adm-catalog__conflicts-dot")).not.toBeNull();
  });

  it("shows the active category and collection count on the Filters button", () => {
    window.history.replaceState(window.history.state, "", "/admin/products?category=cat-1&collection=col-1");
    renderCatalog(initialPage, {
      listState: parseAdminProductsListState({ category: "cat-1", collection: "col-1" }),
      collections: [{
        id: "col-1",
        slug: "charms",
        name: "Charms",
        isStorefrontDefault: false,
        shopifyCollectionId: null,
        status: "ACTIVE",
        visibility: "PUBLIC",
      }],
    });

    expect(screen.getByRole("button", { name: "Filters 2" })).toBeInTheDocument();
  });

  it("opens the Filters sheet below the button and closes it on Escape, outside click, and scroll", async () => {
    const user = userEvent.setup();
    renderCatalog();
    const button = screen.getByRole("button", { name: "Filters" });
    vi.spyOn(button, "getBoundingClientRect").mockReturnValue({
      bottom: 180,
      top: 140,
      left: 16,
      right: 90,
      width: 74,
      height: 40,
      x: 16,
      y: 140,
      toJSON: () => ({}),
    });

    await user.click(button);
    const sheet = screen.getByRole("dialog", { name: "Filters" });
    expect(sheet).toHaveStyle({ top: "188px" });

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Filters" })).not.toBeInTheDocument();

    await user.click(button);
    expect(screen.getByRole("dialog", { name: "Filters" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Close filters" }));
    expect(screen.queryByRole("dialog", { name: "Filters" })).not.toBeInTheDocument();

    await user.click(button);
    expect(screen.getByRole("dialog", { name: "Filters" })).toBeInTheDocument();
    act(() => {
      document.dispatchEvent(new Event("scroll"));
    });
    expect(screen.queryByRole("dialog", { name: "Filters" })).not.toBeInTheDocument();
  });

  it("closes the Filters sheet on an outside click without opening a product", async () => {
    const user = userEvent.setup();
    renderCatalog();

    await user.click(screen.getByRole("button", { name: "Filters" }));
    expect(screen.getByRole("dialog", { name: "Filters" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Close filters" }));

    expect(screen.queryByRole("dialog", { name: "Filters" })).not.toBeInTheDocument();
    expect(mocks.push).not.toHaveBeenCalled();
  });
});
