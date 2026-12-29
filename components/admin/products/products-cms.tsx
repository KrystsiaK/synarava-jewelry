"use client";

import { useCallback, useEffect, useRef, useState, useTransition, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  deleteProductAction,
  updateProductStatusAction,
  type ProductActionState,
  type SavedProductPayload,
} from "@/app/admin/actions/products";
import { reorderCollectionProductAction } from "@/app/admin/actions/catalog-order";
import {
  loadCatalogConflictSignalsAction,
} from "@/app/admin/actions/sync";
import { AdminConfirmModal } from "@/components/admin/shared/admin-confirm-modal";
import { AdminRecordMetaModal } from "@/components/admin/shared/admin-record-meta";
import { BulkTranslateMissingControl } from "@/components/admin/shared/bulk-translate-missing-control";
import { useAdminToast } from "@/components/admin/shared/admin-toast";
import { useSyncedState } from "@/components/admin/shared/use-synced-state";
import type { CatalogConflictViewScope } from "@/components/admin/products/catalog-conflict-view";
import { CatalogConflictWorkspace } from "@/components/admin/products/product-conflict-adapter";
import {
  catalogConflictCheckedAt,
  catalogConflictStatusText,
  productConflictCount,
  productConflictTooltip,
  ProductListDates,
  ProductListMetaLine,
  ProductListSignals,
} from "@/components/admin/products/product-list-signals";
import { collectionSelectOptionLabel } from "@/lib/admin/collection-select-options";
import {
  AdminAlert,
  AdminEntityList,
  AdminIcon,
  AdminIconButton,
  AdminPanel,
  AdminSelectControl,
  AdminTextControl,
} from "@/components/synarava-cms";
import {
  centsToPrice,
  productActionCopy,
} from "@/components/admin/products/product-helpers";
import type {
  ProductCmsProps,
  ProductRowAction,
} from "@/components/admin/products/product-types";
import {
  ADMIN_PRODUCT_SORT_OPTIONS,
  listItemStatusLabel,
  type AdminProductListItem,
  type AdminProductListPage,
  type AdminProductSortKey,
} from "@/lib/admin/list-products-shared";
import {
  ADMIN_PRODUCTS_LIST_ID,
  ADMIN_PRODUCTS_LIST_STORAGE_VERSION,
  ADMIN_PRODUCT_STATUS_OPTIONS,
  adminProductsListSchema,
} from "@/lib/admin/products-list-state";
import { moveCollectionItem, syncedOrderPosition } from "@/lib/catalog/collection-order";
import {
  createAdminListStateAdapter,
  useListState,
} from "@/components/shared/list-state";

const SHOPIFY_CDN_HOST = "cdn.shopify.com";
const SHOPIFY_CDN_PHOTO_WIDTH = "264";
const FILTER_SHEET_GAP_PX = 8;

function catalogPhotoSrc(imageUrl: string): string {
  try {
    const url = new URL(imageUrl);
    if (url.hostname !== SHOPIFY_CDN_HOST) return imageUrl;
    url.searchParams.set("width", SHOPIFY_CDN_PHOTO_WIDTH);
    return url.toString();
  } catch {
    return imageUrl;
  }
}

function patchListItem(item: AdminProductListItem, saved: SavedProductPayload): AdminProductListItem {
  return {
    ...item,
    name: saved.name,
    slug: saved.slug,
    sku: saved.sku,
    status: saved.status,
    visibility: saved.visibility,
    priceCents: saved.variants[0]?.priceCents ?? saved.priceCents,
    imageUrl: saved.imageUrl,
    shopifyCategoryId: saved.shopifyCategoryId,
    shopifyCategoryName: saved.shopifyCategoryName,
    shopifyProductId: saved.shopifyProductId,
    publishedAt: saved.publishedAt ? new Date(saved.publishedAt).toISOString() : null,
    updatedAt: new Date(saved.updatedAt).toISOString(),
    collections: saved.collections.map((membership) => {
      const previous = item.collections.find((entry) => entry.collection.id === membership.collection.id);
      return {
        sortOrder: membership.sortOrder,
        collection: {
          id: membership.collection.id,
          shopifyCollectionId: previous?.collection.shopifyCollectionId ?? null,
        },
      };
    }),
  };
}

async function fetchProductPage(params: {
  q: string;
  status: string;
  category: string;
  collection: string;
  sort: AdminProductSortKey;
  cursor?: string | null;
}): Promise<AdminProductListPage> {
  const search = new URLSearchParams();
  if (params.q.trim()) search.set("q", params.q.trim());
  if (params.status !== "ALL") search.set("status", params.status);
  if (params.category !== "ALL") search.set("category", params.category);
  if (params.collection !== "ALL") search.set("collection", params.collection);
  search.set("sort", params.sort);
  if (params.cursor) search.set("cursor", params.cursor);

  const response = await fetch(`/admin/api/products?${search.toString()}`, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Could not load products.");
  return response.json() as Promise<AdminProductListPage>;
}

const listStateAdapter = createAdminListStateAdapter({
  listId: ADMIN_PRODUCTS_LIST_ID,
  schema: adminProductsListSchema,
  version: ADMIN_PRODUCTS_LIST_STORAGE_VERSION,
});

export function ProductsCms({
  initialPage,
  categories,
  tags,
  collections,
  initialConflictSignals,
  initialListState,
  translationLocales = [],
}: ProductCmsProps) {
  const [products, setProducts] = useState<AdminProductListItem[]>(initialPage.nodes);
  const [hasNextPage, setHasNextPage] = useState(initialPage.hasNextPage);
  const [endCursor, setEndCursor] = useState<string | null>(initialPage.endCursor);
  const [totalCount, setTotalCount] = useState(initialPage.totalCount);
  const [loadingMore, setLoadingMore] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const {
    state: listState,
    draft: listDraft,
    setField: setListField,
    setFieldDebounced: setListFieldDebounced,
    setState: setListState,
    clear: clearListState,
  } = useListState(adminProductsListSchema, listStateAdapter, {
    initialState: initialListState,
    debounceKeys: ["q"],
    debounceMs: 280,
  });

  const query = listDraft.q;
  const debouncedQuery = listState.q;
  const statusFilter = listState.status;
  const categoryFilter = listState.category;
  const collectionFilter = listState.collection;
  const sortBy = listState.sort;

  const [rowAction, setRowAction] = useState<ProductRowAction | null>(null);
  const [editingProduct, setEditingProduct] = useState<AdminProductListItem | null>(null);
  const [rowActionState, setRowActionState] = useState<ProductActionState>({});
  const [conflictListOpen, setConflictListOpen] = useState(false);
  const [conflictViewScope, setConflictViewScope] = useState<CatalogConflictViewScope>({ kind: "catalog" });
  const [focusedConflictProductId, setFocusedConflictProductId] = useState<string | null>(null);
  const [draggedProductId, setDraggedProductId] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filtersSheetTop, setFiltersSheetTop] = useState(0);
  const filtersButtonRef = useRef<HTMLButtonElement>(null);
  const filtersSheetRef = useRef<HTMLDivElement>(null);
  const listAnchorRef = useRef<HTMLDivElement>(null);
  const lastListScrollKeyRef = useRef<string | null>(null);
  const [isRowActionPending, startRowActionTransition] = useTransition();
  const [isOrderPending, startOrderTransition] = useTransition();
  const { pushToast } = useAdminToast();
  const router = useRouter();
  // Follows server data: the banner/counters must update after router.refresh() (check / Apply / Save).
  const [conflictSignals, setConflictSignals] = useSyncedState(initialConflictSignals);
  const closeConflictList = useCallback(() => {
    setConflictListOpen(false);
    setFocusedConflictProductId(null);
    setConflictViewScope({ kind: "catalog" });
  }, []);
  const requestIdRef = useRef(0);
  const skipFilterFetchRef = useRef(true);
  const initialListKeyRef = useRef(JSON.stringify(initialListState));

  function showConflicts(productId: string | null = null) {
    setFocusedConflictProductId(productId);
    setConflictViewScope(productId ? { kind: "product", productId } : { kind: "catalog" });
    setConflictListOpen(true);
  }

  const reloadProductList = useCallback(() => {
    const requestId = ++requestIdRef.current;
    setListError(null);
    return fetchProductPage({
      q: debouncedQuery,
      status: statusFilter,
      category: categoryFilter,
      collection: collectionFilter,
      sort: sortBy,
    })
      .then((page) => {
        if (requestIdRef.current !== requestId) return;
        setProducts(page.nodes);
        setHasNextPage(page.hasNextPage);
        setEndCursor(page.endCursor);
        setTotalCount(page.totalCount);
      })
      .catch(() => {
        if (requestIdRef.current !== requestId) return;
        setListError("Could not refresh the product list.");
      });
  }, [debouncedQuery, statusFilter, categoryFilter, collectionFilter, sortBy]);

  useEffect(() => {
    // Skip the fetch that would duplicate the SSR page for the same filter bag.
    const listKey = JSON.stringify(listState);
    if (skipFilterFetchRef.current && listKey === initialListKeyRef.current) {
      skipFilterFetchRef.current = false;
      return;
    }
    skipFilterFetchRef.current = false;
    void reloadProductList();
  }, [reloadProductList, listState]);

  const listScrollKey = JSON.stringify([
    debouncedQuery,
    statusFilter,
    categoryFilter,
    collectionFilter,
    sortBy,
  ]);

  useEffect(() => {
    // Strict Mode reconnects effects without resetting refs. Skip while the
    // filter key is unchanged so the first paint does not yank the list.
    if (lastListScrollKeyRef.current === listScrollKey) return;
    const isFirstPass = lastListScrollKeyRef.current === null;
    lastListScrollKeyRef.current = listScrollKey;
    if (isFirstPass) return;
    listAnchorRef.current?.scrollIntoView({ block: "start" });
  }, [listScrollKey]);

  /** Pull/create from Shopify updates the DB, but this list is client state — router.refresh alone leaves stale rows until hard reload. */
  function handleConflictsApplied() {
    void (async () => {
      const refreshed = await loadCatalogConflictSignalsAction();
      if (refreshed.signals) setConflictSignals(refreshed.signals);
      else if (refreshed.error) pushToast({ message: refreshed.error, tone: "info" });
      await reloadProductList();
    })();
  }

  const loadMore = useCallback(() => {
    if (!hasNextPage || loadingMore || !endCursor) return;
    setLoadingMore(true);
    const requestId = ++requestIdRef.current;
    void fetchProductPage({
      q: debouncedQuery,
      status: statusFilter,
      category: categoryFilter,
      collection: collectionFilter,
      sort: sortBy,
      cursor: endCursor,
    })
      .then((page) => {
        if (requestIdRef.current !== requestId) return;
        setProducts((current) => {
          const seen = new Set(current.map((item) => item.id));
          return [...current, ...page.nodes.filter((item) => !seen.has(item.id))];
        });
        setHasNextPage(page.hasNextPage);
        setEndCursor(page.endCursor);
        setTotalCount(page.totalCount);
      })
      .catch(() => {
        if (requestIdRef.current !== requestId) return;
        setListError("Could not load more products.");
      })
      .finally(() => {
        if (requestIdRef.current === requestId) setLoadingMore(false);
      });
  }, [hasNextPage, loadingMore, endCursor, debouncedQuery, statusFilter, categoryFilter, collectionFilter, sortBy]);

  function applyCollectionOrder(
    current: AdminProductListItem[],
    collectionId: string,
    orderedProductIds: string[],
  ) {
    const positionByProductId = new Map(
      orderedProductIds.map((productId, sortOrder) => [productId, sortOrder]),
    );
    return current.map((product) => {
      const sortOrder = positionByProductId.get(product.id);
      if (sortOrder == null) return product;
      return {
        ...product,
        collections: product.collections.map((membership) => (
          membership.collection.id === collectionId ? { ...membership, sortOrder } : membership
        )),
      };
    });
  }

  function runRowAction() {
    if (!rowAction) return;

    startRowActionTransition(async () => {
      const formData = new FormData();
      formData.set("productId", rowAction.product.id);

      if (rowAction.action === "delete") {
        formData.set("productSlug", rowAction.product.slug);
        const result = await deleteProductAction(formData);
        setRowActionState(result);
        if (result.error) pushToast({ message: result.error, tone: "error" });
        if (result.success) pushToast({ message: result.success, tone: "success" });
        if (result.deletedProductId) {
          setProducts((current) => current.filter((item) => item.id !== result.deletedProductId));
          setTotalCount((count) => Math.max(0, count - 1));
        }
      } else {
        formData.set("action", rowAction.action);
        const result = await updateProductStatusAction(formData);
        setRowActionState(result);
        if (result.error) pushToast({ message: result.error, tone: "error" });
        if (result.success) pushToast({ message: result.success, tone: "success" });
        if (result.warning) pushToast({ message: result.warning, tone: "info" });
        if (result.product) {
          setProducts((current) =>
            current.map((item) => (item.id === result.product!.id ? patchListItem(item, result.product!) : item)),
          );
        }
      }

      setRowAction(null);
    });
  }

  const modalCopy = rowAction ? productActionCopy(rowAction) : null;
  const selectedCollection = collections.find((collection) => collection.id === collectionFilter);
  const priorityMode = Boolean(selectedCollection) && sortBy === "collection-priority";
  const hasNarrowingFilters = Boolean(debouncedQuery.trim()) || statusFilter !== "ALL" || categoryFilter !== "ALL";
  const canReorder = priorityMode && !hasNarrowingFilters && Boolean(selectedCollection?.shopifyCollectionId);
  const sortOptions = ADMIN_PRODUCT_SORT_OPTIONS.filter(
    (option) => option.value !== "collection-priority" || Boolean(selectedCollection),
  );
  const conflictCount = conflictSignals.totalCount;
  const conflictStatus = catalogConflictStatusText(conflictSignals);
  const conflictCheckedAt = catalogConflictCheckedAt(conflictSignals);
  const activeFilterCount = Number(categoryFilter !== "ALL") + Number(collectionFilter !== "ALL");

  function toggleFilters() {
    if (filtersOpen) {
      setFiltersOpen(false);
      return;
    }
    const bottom = filtersButtonRef.current?.getBoundingClientRect().bottom ?? 0;
    setFiltersSheetTop(bottom + FILTER_SHEET_GAP_PX);
    setFiltersOpen(true);
  }

  useEffect(() => {
    if (!filtersOpen) return;
    const closeFilters = () => setFiltersOpen(false);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeFilters();
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (filtersButtonRef.current?.contains(target)) return;
      if (filtersSheetRef.current?.contains(target)) return;
      closeFilters();
    };
    const onScroll = () => closeFilters();
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("scroll", onScroll, true);
    };
  }, [filtersOpen]);

  function openProduct(productId: string) {
    router.push(`/admin/products/${productId}`);
  }

  function onCardActivate(event: MouseEvent<HTMLElement>, productId: string) {
    const target = event.target as HTMLElement;
    if (target.closest("a, button, input, select, textarea, label")) return;
    openProduct(productId);
  }

  function moveProduct(productId: string, newPosition: number) {
    if (!canReorder || !selectedCollection || isOrderPending) return;
    const currentOrder = products.map((product) => product.id);
    const nextOrder = moveCollectionItem(currentOrder, productId, newPosition);
    if (nextOrder.every((id, index) => id === currentOrder[index])) return;

    const shopifySyncedIds = new Set(
      products.filter((product) => product.shopifyProductId).map((product) => product.id),
    );
    const shopifyPosition = syncedOrderPosition(nextOrder, shopifySyncedIds, productId);

    setProducts((current) => applyCollectionOrder(current, selectedCollection.id, nextOrder));
    startOrderTransition(async () => {
      const result = await reorderCollectionProductAction({
        collectionId: selectedCollection.id,
        productId,
        newPosition: shopifyPosition,
      });
      if (result.error) {
        setProducts((current) => applyCollectionOrder(current, selectedCollection.id, currentOrder));
        pushToast({ message: result.error, tone: "error" });
        return;
      }
      if (result.orderedProductIds) {
        setProducts((current) => applyCollectionOrder(
          current,
          selectedCollection.id,
          result.orderedProductIds!,
        ));
      }
      if (result.success) pushToast({ message: result.success, tone: "success" });
    });
  }

  const categorySelect = (
    <AdminSelectControl
      aria-label="Category"
      value={categoryFilter}
      onChange={(event) => setListField("category", event.target.value)}
    >
      <option value="ALL">All categories</option>
      {categories.map((category) => (
        <option key={category.slug} value={category.slug}>
          {category.name}
        </option>
      ))}
    </AdminSelectControl>
  );

  const collectionSelect = (
    <AdminSelectControl
      aria-label="Collection"
      value={collectionFilter}
      onChange={(event) => {
        const value = event.target.value;
        setListState((prev) => ({
          ...prev,
          collection: value,
          sort: value === "ALL" ? "published" : "collection-priority",
        }));
      }}
    >
      <option value="ALL">All collections</option>
      {collections.map((collection) => (
        <option key={collection.id} value={collection.id}>
          {collectionSelectOptionLabel(collection)}
          {collection.isStorefrontDefault ? " (global priority)" : ""}
        </option>
      ))}
    </AdminSelectControl>
  );

  return (
    <section data-component="ProductsCms" className="adm-catalog">
      <AdminPanel.Root className="adm-catalog__panel">
        <AdminPanel.Header sticky stickyBand="list-workspace" className="adm-catalog__header">
          <div className="adm-catalog__title-row" data-sticky-band="catalog-title">
            <div className="min-w-0">
              <h1 className="adm-glass__title">Catalog</h1>
              <p className="adm-glass__caption">
                {products.length} of {totalCount} products · {categories.length} categories · {tags.length} tags · {collections.length} collections
              </p>
              <p className="adm-catalog__conflict-status adm-catalog__conflict-status--phone" role="status">
                {conflictStatus}
                {conflictCheckedAt ? ` · ${conflictCheckedAt}` : ""}
              </p>
            </div>
            <Link href="/admin/products/new" className="adm-btn-primary">
              New product
            </Link>
          </div>

          <div className="adm-catalog__tabs-row">
            <div className="adm-catalog__status-strip">
              <div className="adm-catalog__tabs" role="tablist" aria-label="Product status">
                {ADMIN_PRODUCT_STATUS_OPTIONS.map((status) => (
                  <button
                    key={status}
                    type="button"
                    role="tab"
                    data-status={status}
                    aria-selected={statusFilter === status}
                    className="adm-catalog__tab"
                    onClick={() => setListField("status", status)}
                  >
                    {status === "ALL" ? "All" : status.charAt(0) + status.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="adm-catalog__conflicts"
                onClick={() => showConflicts()}
              >
                {conflictCount != null && conflictCount > 0 ? (
                  <span className="adm-catalog__conflicts-dot" aria-hidden="true" />
                ) : null}
                Conflicts
                {conflictCount != null ? ` ${conflictCount}` : ""}
              </button>
            </div>
            <p className="adm-catalog__conflict-status adm-catalog__conflict-status--desktop" role="status">
              {conflictStatus}
              {conflictCheckedAt ? ` · ${conflictCheckedAt}` : ""}
            </p>
          </div>

          <div className="adm-catalog__filters">
            <label className="adm-catalog__search">
              <AdminIcon name="magnifyingGlass" size={18} />
              <AdminTextControl
                aria-label="Search"
                value={query}
                onChange={(event) => setListFieldDebounced("q", event.target.value)}
                placeholder="Name, slug, SKU"
              />
            </label>
            <div className="adm-catalog__filters-desktop">
              {categorySelect}
              {collectionSelect}
            </div>
            <button
              ref={filtersButtonRef}
              type="button"
              className="adm-catalog__filters-toggle"
              aria-expanded={filtersOpen}
              onClick={toggleFilters}
            >
              <AdminIcon name="faders" size={18} />
              Filters
              {activeFilterCount > 0 ? ` ${activeFilterCount}` : ""}
            </button>
            <AdminSelectControl
              aria-label="Sort"
              value={sortBy}
              onChange={(event) => setListField("sort", event.target.value as AdminProductSortKey)}
            >
              {sortOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  Sort: {option.shortLabel}
                </option>
              ))}
            </AdminSelectControl>
            <button type="button" className="adm-catalog__clear" onClick={() => clearListState()}>
              Clear
            </button>
          </div>
        </AdminPanel.Header>

        {filtersOpen && typeof document !== "undefined"
          ? createPortal(
              <div
                ref={filtersSheetRef}
                className="adm-glass adm-catalog__filters-sheet"
                role="dialog"
                aria-label="Filters"
                style={{ top: filtersSheetTop }}
              >
                {categorySelect}
                {collectionSelect}
                <button type="button" className="adm-btn-ghost" onClick={() => setFiltersOpen(false)}>
                  Close
                </button>
              </div>,
              document.body,
            )
          : null}

        <AdminPanel.Body className="adm-catalog__body">
          <div ref={listAnchorRef} className="adm-catalog__list-start" />
          <BulkTranslateMissingControl entityType="PRODUCT" locales={translationLocales} />
          <AdminAlert message={rowActionState.error ?? listError ?? undefined} />

          {selectedCollection ? (
            <div className="adm-catalog__order" role="status" aria-live="polite">
              <span>Shopify order · {selectedCollection.name}</span>
              <span>
                {!selectedCollection.shopifyCollectionId
                  ? "Sync this collection with Shopify to arrange products."
                  : !priorityMode
                    ? "Choose Priority under Sort to arrange products."
                    : hasNarrowingFilters
                      ? "Clear search, status, and category filters before arranging the full collection."
                      : isOrderPending
                        ? "Saving the new position in Shopify…"
                        : "Drag a handle or use the arrow buttons. Changes save immediately."}
              </span>
            </div>
          ) : null}

          <div className="adm-catalog__cards">
            {products.length > 0 ? (
              products.map((product) => {
                const status = listItemStatusLabel(product);
                const conflict = conflictSignals.products[product.id];

                return (
                  <article
                    key={product.id}
                    className={selectedCollection ? "adm-catalog-card adm-catalog-card--order" : "adm-catalog-card"}
                    tabIndex={0}
                    onClick={(event) => onCardActivate(event, product.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && event.target === event.currentTarget) {
                        openProduct(product.id);
                      }
                    }}
                    onDragOver={(event) => {
                      if (canReorder) event.preventDefault();
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      const sourceId = event.dataTransfer.getData("text/plain") || draggedProductId;
                      setDraggedProductId(null);
                      if (!sourceId || sourceId === product.id) return;
                      moveProduct(sourceId, products.findIndex((item) => item.id === product.id));
                    }}
                  >
                    {selectedCollection ? (
                      <div className="adm-catalog-card__order">
                        <AdminIconButton
                          label={`Drag ${product.name} to change its priority`}
                          tooltip={product.shopifyProductId ? "Drag to change priority" : "Sync product with Shopify first"}
                          draggable={canReorder && Boolean(product.shopifyProductId)}
                          disabled={!canReorder || !product.shopifyProductId || isOrderPending}
                          className="cursor-grab active:cursor-grabbing"
                          onDragStart={(event) => {
                            setDraggedProductId(product.id);
                            event.dataTransfer.effectAllowed = "move";
                            event.dataTransfer.setData("text/plain", product.id);
                          }}
                          onDragEnd={() => setDraggedProductId(null)}
                        >
                          <AdminIcon name="dotsSixVertical" />
                        </AdminIconButton>
                        <AdminIconButton
                          label={`Move ${product.name} up`}
                          disabled={!canReorder || !product.shopifyProductId || isOrderPending || products[0]?.id === product.id}
                          onClick={() => moveProduct(product.id, products.findIndex((item) => item.id === product.id) - 1)}
                        >
                          <AdminIcon name="caretUp" />
                        </AdminIconButton>
                        <AdminIconButton
                          label={`Move ${product.name} down`}
                          disabled={!canReorder || !product.shopifyProductId || isOrderPending || products.at(-1)?.id === product.id}
                          onClick={() => moveProduct(product.id, products.findIndex((item) => item.id === product.id) + 1)}
                        >
                          <AdminIcon name="caretDown" />
                        </AdminIconButton>
                      </div>
                    ) : null}

                    {product.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        className="adm-catalog-card__photo"
                        src={catalogPhotoSrc(product.imageUrl)}
                        alt={product.name}
                        loading="lazy"
                      />
                    ) : (
                      <span className="adm-catalog-card__photo adm-catalog-card__photo--empty" aria-label="No photo" />
                    )}

                    <div className="adm-catalog-card__copy">
                      <div className="adm-catalog-card__title-row">
                        <Link href={`/admin/products/${product.id}`} className="adm-catalog-card__title">
                          {product.name}
                        </Link>
                        {conflictSignals.recentlyUpdatedProducts[product.id] ? (
                          <AdminIconButton
                            label="Updated from Shopify — open editor to review"
                            tone="warning"
                            onClick={() => router.push(`/admin/products/${product.id}`)}
                          >
                            <AdminIcon name="shoppingBagOpen" />
                          </AdminIconButton>
                        ) : null}
                      </div>
                      <ProductListMetaLine product={product} />
                      <ProductListDates product={product} />
                    </div>

                    <ProductListSignals product={product} />

                    <div className="adm-catalog-card__footer">
                      <div className="adm-catalog-card__commerce">
                        <span className="adm-catalog-card__price">{centsToPrice(product.priceCents)} EUR</span>
                        <span
                          className="adm-catalog-card__status"
                          data-role="workflow-status"
                          data-status={status}
                        >
                          {status.charAt(0) + status.slice(1).toLowerCase()}
                        </span>
                        {conflict ? (
                          <button
                            type="button"
                            className="adm-catalog-card__conflicts"
                            title={productConflictTooltip(conflict)}
                            onClick={() => showConflicts(product.id)}
                          >
                            <AdminIcon name="arrowsLeftRight" size={14} />
                            {productConflictCount(conflict)} conflict{productConflictCount(conflict) === 1 ? "" : "s"}
                          </button>
                        ) : null}
                      </div>

                      <div className="adm-catalog-card__actions">
                        <AdminIconButton
                          label="Details"
                          tooltip="Record details and version history"
                          onClick={() => setEditingProduct(product)}
                        >
                          <AdminIcon name="info" />
                        </AdminIconButton>
                        {status === "PUBLISHED" ? (
                          <AdminIconButton
                            label="Draft"
                            tooltip="Move to draft — hide from the public storefront"
                            onClick={() => setRowAction({ product, action: "draft" })}
                          >
                            <AdminIcon name="eyeSlash" />
                          </AdminIconButton>
                        ) : (
                          <AdminIconButton
                            label="Publish"
                            tooltip="Publish to the public storefront"
                            onClick={() => setRowAction({ product, action: "publish" })}
                            disabled={status === "ARCHIVED"}
                          >
                            <AdminIcon name="eye" />
                          </AdminIconButton>
                        )}
                        {status === "ARCHIVED" ? (
                          <AdminIconButton
                            label="Restore"
                            tooltip="Restore from archive to draft"
                            onClick={() => setRowAction({ product, action: "draft" })}
                          >
                            <AdminIcon name="arrowCounterClockwise" />
                          </AdminIconButton>
                        ) : (
                          <AdminIconButton
                            label="Archive"
                            tooltip="Archive — hide from the site but keep the record"
                            onClick={() => setRowAction({ product, action: "archive" })}
                          >
                            <AdminIcon name="archive" />
                          </AdminIconButton>
                        )}
                        <AdminIconButton
                          label="Delete"
                          tooltip="Permanently delete this product"
                          tone="danger"
                          onClick={() => setRowAction({ product, action: "delete" })}
                        >
                          <AdminIcon name="trash" />
                        </AdminIconButton>
                      </div>
                    </div>
                  </article>
                );
              })
            ) : (
              <p className="adm-glass__caption">No products match the current filters.</p>
            )}
          </div>

          <AdminEntityList.LoadMore
            hasMore={hasNextPage}
            loading={loadingMore}
            onLoadMore={loadMore}
            label={loadingMore ? "Loading more…" : "Scroll for more"}
          />
        </AdminPanel.Body>
      </AdminPanel.Root>

      {modalCopy ? (
        <AdminConfirmModal
          open={Boolean(rowAction)}
          title={modalCopy.title}
          description={modalCopy.description}
          confirmLabel={modalCopy.confirmLabel}
          tone={modalCopy.tone}
          pending={isRowActionPending}
          onCancel={() => setRowAction(null)}
          onConfirm={runRowAction}
        />
      ) : null}

      <CatalogConflictWorkspace
        open={conflictListOpen}
        onClose={closeConflictList}
        signals={conflictSignals}
        onSignalsChange={setConflictSignals}
        items={products.map((product) => ({ id: product.id, name: product.name, sku: product.sku }))}
        focusedId={focusedConflictProductId}
        viewScope={conflictViewScope}
        onToast={(message, tone) => pushToast({ message, tone })}
        onApplied={() => { handleConflictsApplied(); }}
      />

      <AdminRecordMetaModal
        open={Boolean(editingProduct)}
        title={editingProduct?.name ?? "Product"}
        subtitle={editingProduct ? `/${editingProduct.slug}` : undefined}
        href={editingProduct ? `/admin/products/${editingProduct.id}` : "/admin/products"}
        entityType="PRODUCT"
        entityId={editingProduct?.id ?? ""}
        record={editingProduct}
        onClose={() => setEditingProduct(null)}
      />
    </section>
  );
}
