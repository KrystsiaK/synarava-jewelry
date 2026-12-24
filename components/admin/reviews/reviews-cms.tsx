"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  deleteProductReviewPhotoAction,
  moderateProductReviewsAction,
} from "@/app/admin/actions/reviews";
import { ReviewDetail, ReviewProductPhoto } from "@/components/admin/reviews/review-detail";
import type { AdminLocaleTab } from "@/components/admin/shared/admin-locale-workspace";
import { useAdminToast } from "@/components/admin/shared/admin-toast";
import {
  AdminButton,
  AdminConfirmModal,
  AdminSelectField,
  AdminTextField,
} from "@/components/synarava-cms";
import {
  ADMIN_REVIEW_RATING_OPTIONS,
  ADMIN_REVIEW_SORT_OPTIONS,
  ADMIN_REVIEW_STATUS_OPTIONS,
  adminReviewsListSchema,
  type AdminReviewsListState,
} from "@/lib/admin/reviews-list-state";
import { listStateToSearchString } from "@/lib/list-state";
import type { AdminReviewListItem, AdminReviewListPage } from "@/lib/reviews/queries";
import { reviewLanguageLabel, reviewLocaleView } from "@/lib/reviews/translations";
import { cn } from "@/lib/ui";

type ProductOption = { id: string; slug: string; name: string };

const STATUS_LABELS = { ALL: "All", PENDING: "New", PUBLISHED: "On the site", HIDDEN: "Hidden" };
const SORT_LABELS = {
  newest: "Newest first",
  oldest: "Oldest first",
  rating_desc: "Best rating first",
  rating_asc: "Worst rating first",
};

/** Same order as the work: read the new ones, fix the broken ones, leave the rest. */
function groupReviews(items: AdminReviewListItem[], requiredLocales: readonly string[]) {
  const readsWrong = (item: AdminReviewListItem) =>
    requiredLocales.some((code) =>
      ["missing", "wrong"].includes(reviewLocaleView(item, code).state),
    );
  const live = items.filter((item) => item.status === "PUBLISHED");
  return [
    { label: "New", dot: "new", items: items.filter((item) => item.status === "PENDING") },
    { label: "Wrong language on the site", dot: "warn", items: live.filter(readsWrong) },
    { label: "On the site", dot: null, items: live.filter((item) => !readsWrong(item)) },
    { label: "Hidden", dot: null, items: items.filter((item) => item.status === "HIDDEN") },
  ].filter((group) => group.items.length > 0);
}

export function ReviewsCms({
  initialPage,
  initialListState,
  products,
  localeTabs,
  requiredTranslationLocales,
}: {
  initialPage: AdminReviewListPage;
  initialListState: AdminReviewsListState;
  products: ProductOption[];
  /** Same EN + translation tabs as product editors (includes Draft). */
  localeTabs: AdminLocaleTab[];
  /** Published storefront locales only — publish gate (same list as server). */
  requiredTranslationLocales: readonly string[];
}) {
  const router = useRouter();
  const { pushToast } = useAdminToast();
  const [page, setPage] = useState(initialPage);
  const [state, setState] = useState(initialListState);
  const [queryDraft, setQueryDraft] = useState(initialListState.q);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /** Phones show the list or the review, not both. */
  const [isOpen, setIsOpen] = useState(false);
  const [confirming, setConfirming] = useState<"hide" | "publish" | null>(null);
  const [isPending, startTransition] = useTransition();
  const inboxRef = useRef<HTMLElement>(null);

  const groups = groupReviews(page.items, requiredTranslationLocales);
  const selected = page.items.find((item) => item.id === selectedId) ?? groups[0]?.items[0];
  const activeFilters = (["status", "product", "rating", "locale", "from", "to"] as const).filter(
    (key) => state[key] !== "" && state[key] !== "ALL",
  ).length;

  function navigate(patch: Partial<AdminReviewsListState>) {
    const next = { ...state, page: "1", ...patch };
    setState(next);
    const qs = listStateToSearchString(adminReviewsListSchema, next);
    startTransition(() => {
      router.push(qs ? `/admin/reviews?${qs}` : "/admin/reviews");
    });
  }

  function search() {
    if (queryDraft !== state.q) navigate({ q: queryDraft });
  }

  function patchItem(id: string, patch: Partial<AdminReviewListItem>) {
    setPage((current) => ({
      ...current,
      items: current.items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
  }

  function moderate(id: string, status: "PUBLISHED" | "HIDDEN", confirmSuspect = false) {
    startTransition(async () => {
      const formData = new FormData();
      formData.set("status", status);
      formData.set("ids", id);
      if (confirmSuspect) formData.set("confirmSuspect", "true");
      const result = await moderateProductReviewsAction(formData);
      if (result.error) pushToast({ message: result.error, tone: "error" });
      if (result.success) {
        pushToast({
          message: status === "PUBLISHED" ? "The review is on the site." : "Hidden from the site.",
          tone: "success",
        });
        // It moves to another group: keep the same review open.
        setSelectedId(id);
        patchItem(id, { status });
        router.refresh();
      }
      setConfirming(null);
    });
  }

  function removePhoto(item: AdminReviewListItem, photoId: string) {
    startTransition(async () => {
      const formData = new FormData();
      formData.set("photoId", photoId);
      const result = await deleteProductReviewPhotoAction(formData);
      if (result.error) pushToast({ message: result.error, tone: "error" });
      if (result.success) {
        pushToast({ message: result.success, tone: "success" });
        patchItem(item.id, { photos: item.photos.filter((photo) => photo.id !== photoId) });
        router.refresh();
      }
    });
  }

  return (
    <section
      ref={inboxRef}
      data-component="ReviewsCms"
      className="adm-glass adm-glass__panel adm-glass__inbox grid lg:min-h-[40rem] lg:grid-cols-[21rem_minmax(0,1fr)]"
    >
      <div
        className={cn("min-w-0 lg:border-r", isOpen && "max-lg:hidden")}
        style={{ borderColor: "var(--glass-divider)" }}
      >
        <div className="grid gap-3 p-4">
          <AdminTextField
            label="Search"
            value={queryDraft}
            onChange={(event) => setQueryDraft(event.target.value)}
            onBlur={search}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                search();
              }
            }}
            placeholder="Text, name, email, product"
          />
          <details open={activeFilters > 0 || undefined}>
            <summary className="adm-glass__caption w-fit cursor-pointer font-semibold">
              Filters{activeFilters > 0 ? ` (${activeFilters})` : ""}
            </summary>
            <div className="mt-3 grid gap-3">
              <AdminSelectField
                label="Status"
                value={state.status}
                onChange={(event) =>
                  navigate({ status: event.target.value as AdminReviewsListState["status"] })
                }
              >
                {ADMIN_REVIEW_STATUS_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {STATUS_LABELS[value]}
                  </option>
                ))}
              </AdminSelectField>
              <AdminSelectField
                label="Product"
                value={state.product}
                onChange={(event) => navigate({ product: event.target.value })}
              >
                <option value="ALL">All products</option>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                ))}
              </AdminSelectField>
              <AdminSelectField
                label="Rating"
                value={state.rating}
                onChange={(event) =>
                  navigate({ rating: event.target.value as AdminReviewsListState["rating"] })
                }
              >
                {ADMIN_REVIEW_RATING_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {value === "ALL" ? "All ratings" : `${value}★`}
                  </option>
                ))}
              </AdminSelectField>
              <AdminSelectField
                label="Written in"
                value={state.locale}
                onChange={(event) => navigate({ locale: event.target.value })}
              >
                <option value="ALL">Any language</option>
                {[...new Set([...localeTabs.map((tab) => tab.code), state.locale])]
                  .filter((code) => code !== "ALL")
                  .map((code) => (
                    <option key={code} value={code}>
                      {reviewLanguageLabel(code)}
                    </option>
                  ))}
              </AdminSelectField>
              <AdminSelectField
                label="Sort"
                value={state.sort}
                onChange={(event) =>
                  navigate({ sort: event.target.value as AdminReviewsListState["sort"] })
                }
              >
                {ADMIN_REVIEW_SORT_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {SORT_LABELS[value]}
                  </option>
                ))}
              </AdminSelectField>
              <div className="grid grid-cols-2 gap-3">
                <AdminTextField
                  label="From"
                  type="date"
                  value={state.from}
                  onChange={(event) => navigate({ from: event.target.value })}
                />
                <AdminTextField
                  label="To"
                  type="date"
                  value={state.to}
                  onChange={(event) => navigate({ to: event.target.value })}
                />
              </div>
            </div>
          </details>
        </div>

        <nav aria-label="Reviews" className="px-2.5 pb-3 lg:max-h-[44rem] lg:overflow-y-auto">
          {groups.length === 0 ? (
            <p className="adm-glass__caption px-3 py-6">No reviews match these filters.</p>
          ) : null}
          {groups.map((group) => (
            <section key={group.label} aria-label={group.label}>
              <h2 className="adm-glass__caption px-3 pb-1.5 pt-3 font-semibold">
                {group.label} · {group.items.length}
              </h2>
              {group.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="adm-glass__mail"
                  aria-current={item.id === selected?.id}
                  onClick={() => {
                    setSelectedId(item.id);
                    setIsOpen(true);
                    // On phones the review replaces the list: start at its top, not mid-text.
                    if (window.innerWidth < 1024) inboxRef.current?.scrollIntoView();
                  }}
                >
                  <ReviewProductPhoto src={item.productImageUrl} size={48} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{item.authorName}</span>
                    <span className="adm-glass__caption block truncate">{item.productName}</span>
                    <span className="adm-glass__caption block truncate">
                      {item.body || item.title || `${item.rating}★`}
                    </span>
                  </span>
                  {group.dot ? (
                    <span className={`adm-glass__dot adm-glass__dot--${group.dot}`} aria-hidden="true" />
                  ) : null}
                </button>
              ))}
            </section>
          ))}
          {page.total > page.pageSize ? (
            <div className="flex items-center justify-between gap-2 px-3 pt-4">
              <AdminButton
                variant="secondary"
                disabled={page.page <= 1 || isPending}
                onClick={() => navigate({ page: String(page.page - 1) })}
              >
                Previous
              </AdminButton>
              <span className="adm-glass__caption">Page {page.page}</span>
              <AdminButton
                variant="secondary"
                disabled={page.page * page.pageSize >= page.total || isPending}
                onClick={() => navigate({ page: String(page.page + 1) })}
              >
                Next
              </AdminButton>
            </div>
          ) : null}
        </nav>
      </div>

      <div className={cn("flex min-w-0 flex-col", !isOpen && "max-lg:hidden")}>
        <button
          type="button"
          className="adm-glass__link mx-5 mt-5 w-fit lg:hidden"
          onClick={() => setIsOpen(false)}
        >
          All reviews
        </button>
        {selected ? (
          <ReviewDetail
            key={selected.id}
            item={selected}
            locales={localeTabs.map((tab) => tab.code.toLowerCase())}
            requiredLocales={requiredTranslationLocales}
            pending={isPending}
            onPublish={() =>
              selected.signals.length > 0
                ? setConfirming("publish")
                : moderate(selected.id, "PUBLISHED")
            }
            onHide={() => setConfirming("hide")}
            onRemovePhoto={(photoId) => removePhoto(selected, photoId)}
            onItemChange={(patch) => {
              // The fix may move it to another group: keep the same review open.
              setSelectedId((current) => current ?? selected.id);
              patchItem(selected.id, patch);
            }}
          />
        ) : null}
      </div>

      <AdminConfirmModal
        open={confirming === "hide"}
        title="Hide review?"
        description="Visitors will no longer see it. You can publish it again at any time."
        confirmLabel="Hide"
        tone="danger"
        pending={isPending}
        onCancel={() => setConfirming(null)}
        onConfirm={() => selected && moderate(selected.id, "HIDDEN")}
      />
      <AdminConfirmModal
        open={confirming === "publish"}
        title="Publish flagged review?"
        description="Its photos have upload warnings. Publish only after you have looked at them."
        confirmLabel="Publish anyway"
        tone="danger"
        pending={isPending}
        onCancel={() => setConfirming(null)}
        onConfirm={() => selected && moderate(selected.id, "PUBLISHED", true)}
      />
    </section>
  );
}
