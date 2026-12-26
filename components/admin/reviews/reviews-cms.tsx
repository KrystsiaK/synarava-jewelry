"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";

import {
  deleteProductReviewPhotoAction,
  moderateProductReviewsAction,
  saveProductReviewCopyAction,
} from "@/app/admin/actions/reviews";
import { ReviewDetail, ReviewProductPhoto } from "@/components/admin/reviews/review-detail";
import { useReviewsDrafts } from "@/components/admin/reviews/use-reviews-drafts";
import type { AdminLocaleTab } from "@/components/admin/shared/admin-locale-workspace";
import { useAdminToast } from "@/components/admin/shared/admin-toast";
import { useUnsavedChangesGuard } from "@/components/admin/shared/use-unsaved-changes-guard";
import {
  AdminButton,
  AdminConfirmModal,
  AdminSelectControl,
  AdminTextControl,
} from "@/components/synarava-cms";
import { reviewsDraftStore } from "@/lib/admin/draft-store";
import {
  ADMIN_REVIEW_RATING_OPTIONS,
  adminReviewsListSchema,
  type AdminReviewsListState,
} from "@/lib/admin/reviews-list-state";
import { listStateToSearchString } from "@/lib/list-state";
import type { AdminReviewListItem, AdminReviewListPage } from "@/lib/reviews/queries";
import {
  reviewLanguage,
  reviewLanguageLabel,
  reviewLocaleView,
} from "@/lib/reviews/translations";
import { cn } from "@/lib/ui";

/** Same order as the work: read the new ones, fix the broken ones, leave the rest. */
function groupReviews(items: AdminReviewListItem[], requiredLocales: readonly string[]) {
  const needsTranslation = (item: AdminReviewListItem) =>
    requiredLocales.some((code) =>
      ["missing", "wrong"].includes(reviewLocaleView(item, code).state),
    );
  const live = items.filter((item) => item.status === "PUBLISHED");
  return [
    { label: "New", dot: "new", items: items.filter((item) => item.status === "PENDING") },
    { label: "Needs translation", dot: "warn", items: live.filter(needsTranslation) },
    { label: "On the site", dot: null, items: live.filter((item) => !needsTranslation(item)) },
    { label: "Hidden", dot: null, items: items.filter((item) => item.status === "HIDDEN") },
  ].filter((group) => group.items.length > 0);
}

export function ReviewsCms({
  initialPage,
  initialListState,
  localeTabs,
  requiredTranslationLocales,
}: {
  initialPage: AdminReviewListPage;
  initialListState: AdminReviewsListState;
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
  const [confirming, setConfirming] = useState<"hide" | "publish" | "discard-all" | null>(null);
  const [isPending, startTransition] = useTransition();
  const inboxRef = useRef<HTMLElement>(null);
  useReviewsDrafts();
  const { leaveModal } = useUnsavedChangesGuard(reviewsDraftStore.hasDrafts());

  const groups = groupReviews(page.items, requiredTranslationLocales);
  const selected = page.items.find((item) => item.id === selectedId) ?? groups[0]?.items[0];
  const unsavedCount = reviewsDraftStore.reviewIds().length;
  function navigate(patch: Partial<AdminReviewsListState>) {
    const next = { ...state, page: "1", ...patch };
    setState(next);
    const qs = listStateToSearchString(adminReviewsListSchema, next);
    startTransition(() => {
      router.push(qs ? `/admin/reviews?${qs}` : "/admin/reviews");
    });
  }

  function search(q: string) {
    if (q !== state.q) navigate({ q });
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

  function savedCopy(item: AdminReviewListItem, locale: string) {
    if (locale === "original") return { title: item.title, body: item.body };
    const row = item.translations.find((entry) => entry.locale.toLowerCase() === locale);
    return row ? { title: row.title, body: row.body } : { title: "", body: "" };
  }

  function rebaseDrafts(
    reviewId: string,
    copy: { title: string; body: string; translations: AdminReviewListItem["translations"] },
  ) {
    for (const locale of reviewsDraftStore.dirtyLocales(reviewId)) {
      reviewsDraftStore.rebase(reviewId, locale, savedCopy(copy as AdminReviewListItem, locale));
    }
  }

  function saveAll() {
    startTransition(async () => {
      let savedAll = true;
      for (const reviewId of reviewsDraftStore.reviewIds()) {
        const item = page.items.find((entry) => entry.id === reviewId);
        const locales = reviewsDraftStore.dirtyLocales(reviewId);
        const copies = locales.flatMap((locale) => {
          const saved = item
            ? savedCopy(item, locale)
            : reviewsDraftStore.getBase(reviewId, locale);
          if (!saved) return [];
          const value = reviewsDraftStore.readCopy(reviewId, locale, saved);
          const base = reviewsDraftStore.getBase(reviewId, locale) ?? saved;
          return [{
            locale,
            title: value.title,
            body: value.body,
            baseTitle: base.title,
            baseBody: base.body,
          }];
        });
        if (copies.length === 0) {
          if (locales.length > 0) savedAll = false;
          continue;
        }
        const empty = copies.find((copy) => !copy.body.trim());
        if (empty) {
          const languageCode =
            empty.locale !== "original" ? empty.locale : item ? reviewLanguage(item) : null;
          pushToast({
            message: languageCode
              ? `Add text in ${reviewLanguageLabel(languageCode)} before saving.`
              : "Add text before saving.",
            tone: "error",
          });
          savedAll = false;
          continue;
        }
        const result = await saveProductReviewCopyAction({ reviewId, copies });
        if (result.copy) {
          patchItem(reviewId, {
            locale: result.copy.locale,
            localeConfirmed: result.copy.localeConfirmed,
            title: result.copy.title,
            body: result.copy.body,
            translations: result.copy.translations,
          });
        }
        if (result.error) {
          pushToast({ message: result.error, tone: "error" });
          if (result.copy) rebaseDrafts(reviewId, result.copy);
          savedAll = false;
          continue;
        }
        for (const copy of copies) {
          reviewsDraftStore.markSaved(reviewId, copy.locale, { title: copy.title, body: copy.body });
        }
      }
      if (savedAll) pushToast({ message: "Saved.", tone: "success" });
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
        {unsavedCount > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4">
            <p className="adm-glass__caption">
              {unsavedCount === 1
                ? "1 review with unsaved changes"
                : `${unsavedCount} reviews with unsaved changes`}
            </p>
            <div className="flex gap-2">
              <AdminButton variant="secondary" disabled={isPending} onClick={() => setConfirming("discard-all")}>
                Discard all
              </AdminButton>
              <AdminButton disabled={isPending} onClick={saveAll}>
                Save all
              </AdminButton>
            </div>
          </div>
        ) : null}
        <div className="flex items-center gap-3 p-4 pb-2">
          <AdminTextControl
            aria-label="Search reviews"
            placeholder="Search"
            title="Finds text, names, emails and products"
            groupClassName="min-w-0 flex-1"
            startAdornment={<Search className="size-4" aria-hidden="true" />}
            value={queryDraft}
            onChange={(event) => setQueryDraft(event.target.value)}
            onBlur={() => search(queryDraft)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                search(queryDraft);
              }
            }}
            clearable
            onClear={() => search("")}
          />
          <AdminSelectControl
            groupClassName="adm-glass__language adm-glass__filter"
            aria-label="Rating"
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
          </AdminSelectControl>
        </div>

        <nav aria-label="Reviews" className="px-2.5 pb-3 lg:max-h-[44rem] lg:overflow-y-auto">
          {groups.length === 0 ? (
            <p className="adm-glass__caption px-3 py-6">No reviews found.</p>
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
                  {reviewsDraftStore.dirtyLocales(item.id).length > 0 ? (
                    <span
                      className="adm-glass__dot adm-glass__dot--warn"
                      role="img"
                      aria-label="Unsaved changes"
                    />
                  ) : group.dot ? (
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
            localeTabs={localeTabs}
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
      <AdminConfirmModal
        open={confirming === "discard-all"}
        title="Discard unsaved text?"
        description="Every review goes back to the last saved copy."
        confirmLabel="Discard"
        tone="danger"
        pending={isPending}
        onCancel={() => setConfirming(null)}
        onConfirm={() => {
          reviewsDraftStore.discardAll();
          setConfirming(null);
        }}
      />
      {leaveModal}
    </section>
  );
}
