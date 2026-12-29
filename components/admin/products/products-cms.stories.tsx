import { useEffect, type ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { AdminToastProvider } from "@/components/admin/shared/admin-toast";
import type { AdminProductListItem, AdminProductListPage } from "@/lib/admin/list-products-shared";
import { parseAdminProductsListState } from "@/lib/admin/products-list-state";
import type { CatalogConflictSignals } from "@/lib/shopify/catalog-conflict-signals";

import { ProductsCms } from "./products-cms";

function locale(
  code: string,
  label: string,
  percent: number,
  syncStatus: AdminProductListItem["locales"][number]["syncStatus"],
): AdminProductListItem["locales"][number] {
  return {
    code,
    label,
    percent,
    complete: percent >= 100,
    reviewed: percent >= 100,
    syncStatus,
    missing: percent >= 100 ? [] : ["title"],
  };
}

function item(overrides: Partial<AdminProductListItem> = {}): AdminProductListItem {
  return {
    id: "p-magic",
    name: "Magic Charm",
    slug: "magic-charm",
    sku: "MC-1",
    status: "ACTIVE",
    visibility: "PUBLIC",
    priceCents: 1390,
    shopifyCategoryId: "cat-1",
    shopifyCategoryName: "Apparel & Accessories › Jewelry › Charms & Pendants",
    shopifyProductId: "gid://shopify/Product/1",
    syncStatus: "SYNCED",
    lastSyncedAt: "2026-12-28T00:00:00.000Z",
    publishedAt: "2026-12-28T00:00:00.000Z",
    createdAt: "2026-12-20T00:00:00.000Z",
    updatedAt: "2026-12-28T00:00:00.000Z",
    conflictScore: 0,
    imageUrl: "/og-default.jpg",
    locales: [
      locale("en", "English", 100, null),
      locale("pt", "Portuguese", 100, "SYNCED"),
      locale("ru", "Russian", 100, "SYNCED"),
      locale("es", "Spanish", 67, "SYNCED"),
      locale("fr", "French", 0, "PENDING"),
      locale("it", "Italian", 0, "NOT_APPLICABLE"),
    ],
    collections: [{ sortOrder: 0, collection: { id: "col-1", shopifyCollectionId: "gid://shopify/Collection/1" } }],
    ...overrides,
  };
}

const nodes: AdminProductListItem[] = [
  item(),
  item({
    id: "p-signature",
    name: "Signature Bracelet",
    slug: "signature-bracelet",
    priceCents: 5290,
    imageUrl: null,
    conflictScore: 2,
    locales: [
      locale("en", "English", 100, null),
      locale("pt", "Portuguese", 100, "FAILED"),
      locale("ru", "Russian", 97, "SYNCED"),
      locale("es", "Spanish", 0, "PENDING"),
      locale("fr", "French", 0, "PENDING"),
      locale("it", "Italian", 0, "PENDING"),
    ],
  }),
  item({
    id: "p-dream",
    name: "Dream Charm",
    slug: "dream-charm",
    status: "ACTIVE",
    visibility: "PUBLIC",
    conflictScore: 2,
    locales: [
      locale("en", "English", 67, null),
      locale("pt", "Portuguese", 67, "SYNCED"),
      locale("ru", "Russian", 67, "CONFLICT"),
      locale("es", "Spanish", 0, "PENDING"),
      locale("fr", "French", 0, "PENDING"),
      locale("it", "Italian", 0, "PENDING"),
      locale("de", "German", 40, "PENDING"),
      locale("pl", "Polish", 0, "PENDING"),
    ],
  }),
  item({
    id: "p-mischief",
    name: "Mischief Charm",
    slug: "mischief-charm",
    status: "DRAFT",
    visibility: "PRIVATE",
    publishedAt: null,
    locales: [
      locale("en", "English", 100, null),
      locale("pt", "Portuguese", 100, "SYNCED"),
      locale("ru", "Russian", 100, "SYNCED"),
      locale("es", "Spanish", 100, "SYNCED"),
      locale("fr", "French", 100, "SYNCED"),
      locale("it", "Italian", 33, "PENDING"),
    ],
  }),
  item({
    id: "p-orbit",
    name: "Orbit Drop Earrings",
    slug: "orbit-drop-earrings",
    status: "UNLISTED",
    visibility: "UNLISTED",
    priceCents: 2490,
  }),
  item({
    id: "p-archive",
    name: "Archive Charm",
    slug: "archive-charm",
    status: "ARCHIVED",
    visibility: "PRIVATE",
    publishedAt: null,
  }),
];

const page: AdminProductListPage = {
  nodes,
  hasNextPage: false,
  endCursor: null,
  totalCount: 98,
};

const signals: CatalogConflictSignals = {
  state: "failed",
  totalCount: 4,
  checkedAt: "2026-12-28T10:00:00.000Z",
  products: {
    "p-signature": { shared: true, locales: [], leafCount: 2 },
    "p-dream": { shared: false, locales: [{ code: "ru", name: "Russian", nativeName: "Русский", count: 2 }], leafCount: 2 },
  },
  recentlyUpdatedProducts: { "p-magic": { updatedAt: "2026-12-28T09:00:00.000Z" } },
};

function Frame({ children }: { children: ReactNode }) {
  useEffect(() => {
    const original = window.fetch;
    window.fetch = async () =>
      new Response(JSON.stringify(page), { status: 200, headers: { "Content-Type": "application/json" } });
    return () => {
      window.fetch = original;
    };
  }, []);

  return (
    <AdminToastProvider>
      <div className="admin-terminal admin-modal-root min-h-screen bg-[var(--adm-bg)] p-4 text-[var(--adm-ink)]">
        <div className="adm-glass adm-glass--page">{children}</div>
      </div>
    </AdminToastProvider>
  );
}

const meta = {
  title: "admin/CatalogList",
  component: ProductsCms,
  decorators: [
    (Story) => (
      <Frame>
        <Story />
      </Frame>
    ),
  ],
} satisfies Meta<typeof ProductsCms>;

export default meta;

type Story = StoryObj<typeof meta>;

const baseArgs = {
  initialPage: page,
  categories: [{ slug: "cat-1", name: "Jewelry" }],
  tags: [
    { id: "t1", slug: "gold", name: "gold", createdAt: new Date("2026-12-01"), updatedAt: new Date("2026-12-01") },
  ],
  collections: [
    {
      id: "col-1",
      slug: "charms",
      name: "Charms",
      isStorefrontDefault: true,
      shopifyCollectionId: "gid://shopify/Collection/1",
      status: "ACTIVE" as const,
      visibility: "PUBLIC" as const,
    },
  ],
  initialConflictSignals: signals,
  initialListState: parseAdminProductsListState({}),
  translationLocales: [{ code: "pt", label: "Português" }],
};

export const EveryState: Story = {
  args: baseArgs,
};

export const Empty: Story = {
  args: {
    ...baseArgs,
    initialPage: { nodes: [], hasNextPage: false, endCursor: null, totalCount: 0 },
    initialConflictSignals: { ...signals, state: "ready", totalCount: 0, products: {}, recentlyUpdatedProducts: {} },
  },
};

export const CollectionOrder: Story = {
  args: {
    ...baseArgs,
    initialListState: parseAdminProductsListState({ collection: "col-1", sort: "collection-priority" }),
  },
};
