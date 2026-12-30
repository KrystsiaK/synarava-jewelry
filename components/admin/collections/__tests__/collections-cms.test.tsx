import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ reorderCollectionAction: vi.fn(), push: vi.fn() }));

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/collections",
  useRouter: () => ({ push: mocks.push, refresh: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));
vi.mock("@/app/admin/actions/collections", () => ({
  deleteCollectionAction: vi.fn(),
  reorderCollectionAction: mocks.reorderCollectionAction,
  saveCollectionAction: vi.fn(),
  updateCollectionStatusAction: vi.fn(),
}));
vi.mock("@/app/admin/actions/sync", async () => {
  const { adminSyncActionMocks } = await import("@/test/mocks/admin-sync-actions");
  return { ...adminSyncActionMocks };
});
vi.mock("@/components/admin/collections/collection-conflict-adapter", () => ({
  CollectionConflictWorkspace: ({ open }: { open: boolean }) => (open ? <div>Conflicts window</div> : null),
}));

import type { AdminCollection } from "@/components/admin/collections/collection-types";
import { CollectionsCms } from "@/components/admin/collections/collections-cms";

function collection(id: string, name: string, sortOrder: number, live: boolean, products: number) {
  return {
    id, name, sortOrder,
    slug: name.toLowerCase(),
    createdAt: new Date("2026-01-01"),
    updatedAt: new Date("2026-01-02"),
    publishedAt: null,
    status: live ? "ACTIVE" : "DRAFT",
    visibility: live ? "PUBLIC" : "PRIVATE",
    heroImageUrl: null,
    shopifyCollectionId: null,
    translations: [],
    _count: { products },
  } as unknown as AdminCollection;
}

const signals = {
  state: "ready" as const,
  totalCount: 2,
  checkedAt: null,
  products: { a: { shared: true, leafCount: 2, locales: [] } },
  recentlyUpdatedProducts: {},
};

function renderList() {
  render(
    <CollectionsCms
      collections={[collection("a", "Charms", 1, true, 1), collection("b", "Pearls", 2, false, 3)]}
      initialConflictSignals={signals}
      translationLocales={[{ code: "pt", label: "Portuguese" }]}
    />,
  );
}

const card = (name: string) => screen.getByRole("link", { name }).closest("article")!;

describe("CollectionsCms", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows products, status, languages and conflicts on the card", () => {
    renderList();
    expect(card("Charms")).toHaveTextContent("1 product");
    expect(card("Charms").querySelector('[data-role="workflow-status"]')).toHaveTextContent("Published");
    expect(within(card("Charms")).getByLabelText(/Portuguese translation 0%/)).toBeInTheDocument();
    expect(within(card("Charms")).getByRole("button", { name: /2 conflicts/ })).toBeInTheDocument();
    expect(card("Pearls")).toHaveTextContent("3 products");
    expect(within(card("Pearls")).queryByRole("button", { name: /conflict/ })).not.toBeInTheDocument();
  });

  it("filters by status and locks the order arrows while filtered", async () => {
    const user = userEvent.setup();
    renderList();
    expect(screen.getByRole("button", { name: "Move Pearls up" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Move Charms up" })).toBeDisabled();

    await user.click(screen.getByRole("tab", { name: "Draft" }));
    expect(screen.queryByRole("link", { name: "Charms" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Move Pearls up" })).toBeDisabled();
  });

  it("opens the conflicts window", async () => {
    renderList();
    await userEvent.click(screen.getByRole("button", { name: "Conflicts 2" }));
    expect(screen.getByText("Conflicts window")).toBeInTheDocument();
  });
});
