"use client";

import { useCallback, useMemo, useState, useTransition, type MouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  deleteCollectionAction,
  moveCollectionOrderAction,
  updateCollectionStatusAction,
  type CollectionActionState,
} from "@/app/admin/actions/collections";
import { AdminConfirmModal } from "@/components/admin/shared/admin-confirm-modal";
import { AdminRecordMetaModal } from "@/components/admin/shared/admin-record-meta";
import { BulkTranslateMissingControl } from "@/components/admin/shared/bulk-translate-missing-control";
import { useAdminToast } from "@/components/admin/shared/admin-toast";
import { useSyncedState } from "@/components/admin/shared/use-synced-state";
import type { CollectionConflictViewScope } from "@/components/admin/collections/collection-conflict-view";
import { CollectionConflictWorkspace } from "@/components/admin/collections/collection-conflict-adapter";
import {
  collectionActionCopy,
  collectionLocaleSignals,
  collectionStatusLabel,
  normalizeCollections,
} from "@/components/admin/collections/collection-helpers";
import type { AdminCollection, CollectionRowAction } from "@/components/admin/collections/collection-types";
import { sizedImage } from "@/components/admin/products/product-helpers";
import {
  catalogConflictCheckedAt,
  catalogConflictStatusText,
  productConflictCount,
  productConflictTooltip,
  ProductListDates,
  ProductListSignals,
} from "@/components/admin/products/product-list-signals";
import { AdminAlert, AdminIcon, AdminIconButton, AdminPanel, CatalogRowActions } from "@/components/synarava-cms";
import type { CatalogConflictSignals } from "@/lib/shopify/catalog-conflict-signals";

const initialState: CollectionActionState = {};
const STATUS_FILTERS = ["ALL", "PUBLISHED", "DRAFT", "ARCHIVED"] as const;

function sentenceCase(value: string) {
  return value.charAt(0) + value.slice(1).toLowerCase();
}

export function CollectionsCms({
  collections,
  initialConflictSignals,
  translationLocales = [],
}: {
  collections: AdminCollection[];
  initialConflictSignals: CatalogConflictSignals;
  translationLocales?: readonly { code: string; label: string }[];
}) {
  // Follow server data: after router.refresh() (check / Apply / Save) the list must show fresh values.
  const serverItems = useMemo(() => normalizeCollections(collections), [collections]);
  const [items, setItems] = useSyncedState(serverItems);
  const [rowAction, setRowAction] = useState<CollectionRowAction | null>(null);
  const [editingCollection, setEditingCollection] = useState<AdminCollection | null>(null);
  const [rowState, setRowState] = useState<CollectionActionState>(initialState);
  const [isPending, startTransition] = useTransition();
  const [conflictListOpen, setConflictListOpen] = useState(false);
  const [conflictViewScope, setConflictViewScope] = useState<CollectionConflictViewScope>({ kind: "catalog" });
  const [focusedConflictCollectionId, setFocusedConflictCollectionId] = useState<string | null>(null);
  const modalCopy = rowAction ? collectionActionCopy(rowAction) : null;
  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_FILTERS)[number]>("ALL");
  const router = useRouter();
  const { pushToast } = useAdminToast();
  const [conflictSignals, setConflictSignals] = useSyncedState(initialConflictSignals);
  const closeConflictList = useCallback(() => {
    setConflictListOpen(false);
    setFocusedConflictCollectionId(null);
    setConflictViewScope({ kind: "catalog" });
  }, []);

  function showConflicts(collectionId: string | null = null) {
    setFocusedConflictCollectionId(collectionId);
    setConflictViewScope(collectionId ? { kind: "collection", collectionId } : { kind: "catalog" });
    setConflictListOpen(true);
  }

  function handleUpdated(collection: AdminCollection) {
    setItems((current) =>
      normalizeCollections(
        current.map((item) => (item.id === collection.id ? collection : item)),
      ),
    );
  }

  function handleDeleted(collectionId: string) {
    setItems((current) => current.filter((item) => item.id !== collectionId));
  }

  function runRowAction() {
    if (!rowAction) return;

    startTransition(async () => {
      const formData = new FormData();
      formData.set("collectionId", rowAction.collection.id);

      if (rowAction.action === "delete") {
        formData.set("collectionSlug", rowAction.collection.slug);
        const result = await deleteCollectionAction(initialState, formData);
        setRowState(result);
        if (result.error) pushToast({ message: result.error, tone: "error" });
        if (result.success) pushToast({ message: result.success, tone: "success" });
        if (result.deletedCollectionId) {
          handleDeleted(result.deletedCollectionId);
        }
      } else {
        formData.set("action", rowAction.action);
        const result = await updateCollectionStatusAction(initialState, formData);
        setRowState(result);
        if (result.error) pushToast({ message: result.error, tone: "error" });
        if (result.success) pushToast({ message: result.success, tone: "success" });
        if (result.collection) {
          handleUpdated(result.collection);
        }
      }

      setRowAction(null);
    });
  }

  function moveCollection(collection: AdminCollection, direction: "up" | "down") {
    startTransition(async () => {
      const formData = new FormData();
      formData.set("collectionId", collection.id);
      formData.set("direction", direction);
      const result = await moveCollectionOrderAction(initialState, formData);
      setRowState(result);
      if (result.error) pushToast({ message: result.error, tone: "error" });
      if (result.success) pushToast({ message: result.success, tone: "success" });
      if (result.collections) {
        setItems(normalizeCollections(result.collections));
      }
    });
  }

  const conflictCount = conflictSignals.totalCount;
  const conflictStatus = [catalogConflictStatusText(conflictSignals), catalogConflictCheckedAt(conflictSignals)]
    .filter(Boolean)
    .join(" · ");
  const visibleItems = statusFilter === "ALL"
    ? items
    : items.filter((collection) => collectionStatusLabel(collection) === statusFilter);

  function onCardActivate(event: MouseEvent<HTMLElement>, collectionId: string) {
    if ((event.target as HTMLElement).closest("a, button, input, select, textarea, label")) return;
    router.push(`/admin/collections/${collectionId}`);
  }

  return (
    <section data-component="CollectionsCms" className="adm-catalog">
      <AdminPanel.Root className="adm-catalog__panel">
        <AdminPanel.Header sticky stickyBand="list-workspace" className="adm-catalog__header">
          <div className="adm-catalog__title-row" data-sticky-band="catalog-title">
            <div className="min-w-0">
              <h1 className="adm-glass__title">Collections</h1>
              <p className="adm-glass__caption">
                {items.length} collection{items.length === 1 ? "" : "s"} in the order shown on the site
              </p>
              <p className="adm-catalog__conflict-status adm-catalog__conflict-status--phone" role="status">
                {conflictStatus}
              </p>
            </div>
            <Link href="/admin/collections/new" className="adm-btn-primary">
              New collection
            </Link>
          </div>

          <div className="adm-catalog__tabs-row">
            <div className="adm-catalog__status-strip">
              <div className="adm-catalog__tabs" role="tablist" aria-label="Collection status">
                {STATUS_FILTERS.map((status) => (
                  <button
                    key={status}
                    type="button"
                    role="tab"
                    data-status={status}
                    aria-selected={statusFilter === status}
                    className="adm-catalog__tab"
                    onClick={() => setStatusFilter(status)}
                  >
                    {sentenceCase(status)}
                  </button>
                ))}
              </div>
              <button type="button" className="adm-catalog__conflicts" onClick={() => showConflicts()}>
                {conflictCount ? <span className="adm-catalog__conflicts-dot" aria-hidden="true" /> : null}
                Conflicts{conflictCount != null ? ` ${conflictCount}` : ""}
              </button>
            </div>
            <p className="adm-catalog__conflict-status adm-catalog__conflict-status--desktop" role="status">
              {conflictStatus}
            </p>
          </div>
        </AdminPanel.Header>

        <AdminPanel.Body className="adm-catalog__body">
          <BulkTranslateMissingControl entityType="COLLECTION" locales={translationLocales} />
          <AdminAlert message={rowState.error} />

          <div className="adm-catalog__cards">
            {visibleItems.length > 0 ? (
              visibleItems.map((collection, index) => {
                const status = collectionStatusLabel(collection);
                const conflict = conflictSignals.products[collection.id];
                const productCount = collection._count?.products ?? 0;
                // The server moves within the full list, so arrows wait for the unfiltered one.
                const orderLocked = isPending || statusFilter !== "ALL";

                return (
                  <article
                    key={collection.id}
                    className="adm-catalog-card adm-catalog-card--order adm-catalog-card--collection"
                    tabIndex={0}
                    onClick={(event) => onCardActivate(event, collection.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && event.target === event.currentTarget) {
                        router.push(`/admin/collections/${collection.id}`);
                      }
                    }}
                  >
                    <div className="adm-catalog-card__order">
                      <AdminIconButton
                        label={`Move ${collection.name} up`}
                        disabled={orderLocked || index === 0}
                        onClick={() => moveCollection(collection, "up")}
                      >
                        <AdminIcon name="caretUp" />
                      </AdminIconButton>
                      <AdminIconButton
                        label={`Move ${collection.name} down`}
                        disabled={orderLocked || index === visibleItems.length - 1}
                        onClick={() => moveCollection(collection, "down")}
                      >
                        <AdminIcon name="caretDown" />
                      </AdminIconButton>
                    </div>

                    {collection.heroImageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        className="adm-catalog-card__photo"
                        src={sizedImage(collection.heroImageUrl, 264)}
                        alt={collection.name}
                        loading="lazy"
                      />
                    ) : (
                      <span className="adm-catalog-card__photo adm-catalog-card__photo--empty" aria-label="No photo" />
                    )}

                    <div className="adm-catalog-card__copy">
                      <div className="adm-catalog-card__title-row">
                        <Link href={`/admin/collections/${collection.id}`} className="adm-catalog-card__title">
                          {collection.name}
                        </Link>
                      </div>
                      <p className="adm-catalog-card__meta">
                        <span className="adm-catalog-card__slug">/{collection.slug}</span>
                      </p>
                      <ProductListDates product={collection} live={status === "PUBLISHED"} />
                    </div>

                    <ProductListSignals product={{ locales: collectionLocaleSignals(collection, translationLocales) }} />

                    <div className="adm-catalog-card__footer">
                      <div className="adm-catalog-card__commerce">
                        <span className="adm-catalog-card__price">
                          {productCount} product{productCount === 1 ? "" : "s"}
                        </span>
                        <span className="adm-catalog-card__status" data-role="workflow-status" data-status={status}>
                          {sentenceCase(status)}
                        </span>
                        {conflict ? (
                          <button
                            type="button"
                            className="adm-catalog-card__conflicts"
                            title={productConflictTooltip(conflict)}
                            onClick={() => showConflicts(collection.id)}
                          >
                            <AdminIcon name="arrowsLeftRight" size={14} />
                            {productConflictCount(conflict)} conflict{productConflictCount(conflict) === 1 ? "" : "s"}
                          </button>
                        ) : null}
                      </div>
                      <CatalogRowActions
                        noun="collection"
                        status={status}
                        onDetails={() => setEditingCollection(collection)}
                        onAction={(action) => setRowAction({ collection, action })}
                      />
                    </div>
                  </article>
                );
              })
            ) : (
              <p className="adm-glass__caption">
                {items.length > 0
                  ? `No ${statusFilter.toLowerCase()} collections.`
                  : "No collections yet. Create your first one with New collection."}
              </p>
            )}
          </div>
        </AdminPanel.Body>
      </AdminPanel.Root>

      {modalCopy ? (
        <AdminConfirmModal
          open={Boolean(rowAction)}
          title={modalCopy.title}
          description={modalCopy.description}
          confirmLabel={modalCopy.confirmLabel}
          tone={modalCopy.tone}
          pending={isPending}
          onCancel={() => setRowAction(null)}
          onConfirm={runRowAction}
        />
      ) : null}

      <AdminRecordMetaModal
        open={Boolean(editingCollection)}
        title={editingCollection?.name ?? "Collection"}
        subtitle={editingCollection ? `/${editingCollection.slug}` : undefined}
        href={
          editingCollection
            ? `/admin/collections/${editingCollection.id}`
            : "/admin/collections"
        }
        entityType="COLLECTION"
        entityId={editingCollection?.id ?? ""}
        record={editingCollection}
        onClose={() => setEditingCollection(null)}
      />

      <CollectionConflictWorkspace
        open={conflictListOpen}
        onClose={closeConflictList}
        signals={conflictSignals}
        onSignalsChange={setConflictSignals}
        items={items.map((collection) => ({ id: collection.id, name: collection.name, slug: collection.slug }))}
        focusedId={focusedConflictCollectionId}
        viewScope={conflictViewScope}
        onToast={(message, tone) => pushToast({ message, tone })}
      />
    </section>
  );
}
