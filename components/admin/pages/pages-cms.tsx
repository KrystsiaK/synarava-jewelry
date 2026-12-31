"use client";

import { useMemo, useState, useTransition, type MouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  deletePageAction,
  updatePageStatusAction,
  type PageActionState,
  type SavedPagePayload,
} from "@/app/admin/actions/pages";
import { AdminConfirmModal } from "@/components/admin/shared/admin-confirm-modal";
import { AdminRecordMetaModal } from "@/components/admin/shared/admin-record-meta";
import { BulkTranslateMissingControl } from "@/components/admin/shared/bulk-translate-missing-control";
import { useAdminToast } from "@/components/admin/shared/admin-toast";
import { useSyncedState } from "@/components/admin/shared/use-synced-state";
import {
  groupedPages,
  isProtectedPage,
  pageActionCopy,
  pageFallbackIcon,
  pageHeroImage,
  pageListMeta,
  pageListTitle,
  pageLocaleSignals,
  pageStatusLabel,
} from "@/components/admin/pages/page-helpers";
import type { PageRowAction } from "@/components/admin/pages/page-types";
import { sizedImage } from "@/components/admin/products/product-helpers";
import {
  catalogConflictCheckedAt,
  catalogConflictStatusText,
  productConflictCount,
  productConflictTooltip,
  ProductListSignals,
} from "@/components/admin/products/product-list-signals";
import { AdminAlert, AdminIcon, AdminPanel, CatalogRowActions } from "@/components/synarava-cms";
import { formatAdminDate } from "@/lib/format/admin-date";
import type { CatalogConflictSignals } from "@/lib/shopify/catalog-conflict-signals";

const STATUS_FILTERS = ["ALL", "PUBLISHED", "DRAFT", "ARCHIVED"] as const;

function sentenceCase(value: string) {
  return value.charAt(0) + value.slice(1).toLowerCase();
}

export function PagesCms({
  pages: initialPages,
  initialConflictSignals,
  translationLocales = [],
}: {
  pages: SavedPagePayload[];
  initialConflictSignals: CatalogConflictSignals;
  translationLocales?: readonly { code: string; label: string }[];
}) {
  const serverItems = useMemo(() => initialPages, [initialPages]);
  const [pages, setPages] = useSyncedState(serverItems);
  const [conflictSignals] = useSyncedState(initialConflictSignals);
  const [rowAction, setRowAction] = useState<PageRowAction | null>(null);
  const [editingPage, setEditingPage] = useState<SavedPagePayload | null>(null);
  const [rowState, setRowState] = useState<PageActionState>({});
  const [isPending, startTransition] = useTransition();
  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_FILTERS)[number]>("ALL");
  const [conflictsOnly, setConflictsOnly] = useState(false);
  const modalCopy = rowAction ? pageActionCopy(rowAction) : null;
  const router = useRouter();
  const { pushToast } = useAdminToast();

  function handleUpdated(page: SavedPagePayload) {
    setPages((current) => current.map((item) => (item.slug === page.slug ? page : item)));
  }

  function handleDeleted(slug: string) {
    setPages((current) => current.filter((item) => item.slug !== slug));
  }

  function runRowAction() {
    if (!rowAction) return;

    startTransition(async () => {
      const formData = new FormData();
      formData.set("slug", rowAction.page.slug);
      if (rowAction.action === "delete") {
        const result = await deletePageAction(formData);
        setRowState(result);
        if (result.error) pushToast({ message: result.error, tone: "error" });
        if (result.success) pushToast({ message: result.success, tone: "success" });
        if (!result.error) handleDeleted(rowAction.page.slug);
      } else {
        formData.set("action", rowAction.action);
        const result = await updatePageStatusAction(formData);
        setRowState(result);
        if (result.error) pushToast({ message: result.error, tone: "error" });
        if (result.success) pushToast({ message: result.success, tone: "success" });
        if (result.page) handleUpdated(result.page);
      }
      setRowAction(null);
    });
  }

  const conflictCount = conflictSignals.totalCount;
  const conflictStatus = [catalogConflictStatusText(conflictSignals), catalogConflictCheckedAt(conflictSignals)]
    .filter(Boolean)
    .join(" · ");
  const visiblePages = pages.filter((page) => {
    if (statusFilter !== "ALL" && pageStatusLabel(page) !== statusFilter) return false;
    if (conflictsOnly && !conflictSignals.products[page.id]) return false;
    return true;
  });
  const groups = groupedPages(visiblePages);

  function onCardActivate(event: MouseEvent<HTMLElement>, slug: string) {
    if ((event.target as HTMLElement).closest("a, button, input, select, textarea, label")) return;
    router.push(`/admin/pages/${slug}`);
  }

  return (
    <section data-component="PagesCms" className="adm-catalog">
      <AdminPanel.Root className="adm-catalog__panel">
        <AdminPanel.Header sticky stickyBand="list-workspace" className="adm-catalog__header">
          <div className="adm-catalog__title-row" data-sticky-band="catalog-title">
            <div className="min-w-0">
              <h1 className="adm-glass__title">Pages</h1>
              <p className="adm-glass__caption">
                {pages.length} page{pages.length === 1 ? "" : "s"} on your site
              </p>
              <p className="adm-catalog__conflict-status adm-catalog__conflict-status--phone" role="status">
                {conflictStatus}
              </p>
            </div>
            <Link href="/admin/pages/new" className="adm-btn-primary">
              New page
            </Link>
          </div>

          <div className="adm-catalog__tabs-row">
            <div className="adm-catalog__status-strip">
              <div className="adm-catalog__tabs" role="tablist" aria-label="Page status">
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
              <button
                type="button"
                className="adm-catalog__conflicts"
                aria-pressed={conflictsOnly}
                onClick={() => setConflictsOnly((current) => !current)}
              >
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
          <BulkTranslateMissingControl entityType="PAGE" locales={translationLocales} />
          <AdminAlert message={rowState.error} />

          {groups.length > 0 ? (
            groups.map((group) => (
              <section key={group.title} className="adm-catalog__group">
                <h2 className="adm-catalog__group-title">{group.title}</h2>
                <div className="adm-catalog__cards">
                  {group.pages.map((page) => {
                    const status = pageStatusLabel(page);
                    const conflict = conflictSignals.products[page.id];
                    const photo = pageHeroImage(page);
                    const title = pageListTitle(page);

                    return (
                      <article
                        key={page.id}
                        className="adm-catalog-card adm-catalog-card--page"
                        tabIndex={0}
                        onClick={(event) => onCardActivate(event, page.slug)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" && event.target === event.currentTarget) {
                            router.push(`/admin/pages/${page.slug}`);
                          }
                        }}
                      >
                        {photo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            className="adm-catalog-card__photo"
                            src={sizedImage(photo, 180)}
                            alt=""
                            loading="lazy"
                          />
                        ) : (
                          <span className="adm-catalog-card__photo adm-page-tile" aria-label="No photo">
                            <AdminIcon name={pageFallbackIcon(page.slug)} size={26} />
                          </span>
                        )}

                        <div className="adm-catalog-card__copy">
                          <div className="adm-catalog-card__title-row">
                            <Link href={`/admin/pages/${page.slug}`} className="adm-catalog-card__title">
                              {title}
                            </Link>
                          </div>
                          <p className="adm-catalog-card__meta">
                            <span className="adm-catalog-card__slug">/{page.slug}{pageListMeta(page)}</span>
                          </p>
                          <p className="adm-catalog-card__dates">
                            Updated {formatAdminDate(page.updatedAt)} · Created {formatAdminDate(page.createdAt)}
                          </p>
                        </div>

                        <ProductListSignals product={{ locales: pageLocaleSignals(page, translationLocales) }} />

                        <div className="adm-catalog-card__footer">
                          <div className="adm-catalog-card__commerce">
                            <span className="adm-catalog-card__status" data-role="workflow-status" data-status={status}>
                              {sentenceCase(status)}
                            </span>
                            {conflict ? (
                              <Link
                                href={`/admin/translations?entityType=PAGE&entityId=${page.id}`}
                                className="adm-catalog-card__conflicts"
                                title={productConflictTooltip(conflict)}
                              >
                                <AdminIcon name="arrowsLeftRight" size={14} />
                                {productConflictCount(conflict)} conflict{productConflictCount(conflict) === 1 ? "" : "s"}
                              </Link>
                            ) : null}
                          </div>
                          <CatalogRowActions
                            noun="page"
                            status={status}
                            hideDelete={isProtectedPage(page.slug)}
                            onDetails={() => setEditingPage(page)}
                            onAction={(action) => setRowAction({ page, action })}
                          />
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))
          ) : (
            <p className="adm-glass__caption">
              {pages.length > 0
                ? conflictsOnly
                  ? "No pages with conflicts."
                  : `No ${statusFilter.toLowerCase()} pages.`
                : "No pages yet. Create your first one with New page."}
            </p>
          )}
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
        open={Boolean(editingPage)}
        title={editingPage ? pageListTitle(editingPage) : "Page"}
        subtitle={editingPage ? `/${editingPage.slug}` : undefined}
        href={editingPage ? `/admin/pages/${editingPage.slug}` : "/admin/pages"}
        entityType="PAGE"
        entityId={editingPage?.id ?? ""}
        record={editingPage}
        onClose={() => setEditingPage(null)}
      />
    </section>
  );
}
