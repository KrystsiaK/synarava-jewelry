"use client";
/* eslint-disable no-restricted-syntax -- legacy admin form still uses raw/hidden inputs; migrate to synarava-cms in a dedicated PR */

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { EyeOff, RotateCcw, Upload } from "lucide-react";

import {
  deleteProductReviewPhotoAction,
  moderateProductReviewsAction,
  type AdminReviewsActionState,
} from "@/app/admin/actions/reviews";
import { ReviewTranslationCard } from "@/components/admin/reviews/review-translation-card";
import type { AdminLocaleTab } from "@/components/admin/shared/admin-locale-workspace";
import { useAdminToast } from "@/components/admin/shared/admin-toast";
import {
  AdminAlert,
  AdminButton,
  AdminConfirmModal,
  AdminEntityList,
  AdminIconButton,
  AdminListWorkspace,
  AdminSelectField,
  AdminSignalChip,
  AdminStatusBadge,
  AdminTextField,
} from "@/components/synarava-cms";
import { REVIEW_UPLOAD_SIGNAL_LABELS } from "@/lib/reviews/photo-config";
import { listStateToSearchString } from "@/lib/list-state";
import {
  ADMIN_REVIEW_RATING_OPTIONS,
  ADMIN_REVIEW_SORT_OPTIONS,
  ADMIN_REVIEW_STATUS_OPTIONS,
  adminReviewsListSchema,
  type AdminReviewsListState,
} from "@/lib/admin/reviews-list-state";
import type { AdminReviewListItem, AdminReviewListPage } from "@/lib/reviews/queries";
import { missingReviewTranslationLocales } from "@/lib/reviews/translations";

const REVIEW_GRID =
  "xl:grid-cols-[2rem_minmax(0,1.2fr)_4.5rem_5rem_5rem_minmax(0,1.4fr)_8rem]";

type ProductOption = { id: string; slug: string; name: string };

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
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [hideConfirmIds, setHideConfirmIds] = useState<string[] | null>(null);
  const [suspectPublishIds, setSuspectPublishIds] = useState<string[] | null>(null);
  const [actionState, setActionState] = useState<AdminReviewsActionState>({});
  const [isPending, startTransition] = useTransition();

  function navigate(next: AdminReviewsListState) {
    setState(next);
    const qs = listStateToSearchString(adminReviewsListSchema, next);
    startTransition(() => {
      router.push(qs ? `/admin/reviews?${qs}` : "/admin/reviews");
    });
  }

  function toggleId(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected((current) => {
      if (current.size === page.items.length) return new Set();
      return new Set(page.items.map((item) => item.id));
    });
  }

  function requestPublish(ids: string[]) {
    const suspects = page.items.filter(
      (item) => ids.includes(item.id) && (item.signals?.length ?? 0) > 0,
    );
    if (suspects.length > 0) {
      setSuspectPublishIds(ids);
      return;
    }
    runModerate(ids, "PUBLISHED");
  }

  function runModerate(
    ids: string[],
    status: "PUBLISHED" | "HIDDEN" | "PENDING",
    confirmSuspect = false,
  ) {
    if (ids.length === 0) return;
    startTransition(async () => {
      const formData = new FormData();
      formData.set("status", status);
      if (confirmSuspect) formData.set("confirmSuspect", "true");
      for (const id of ids) formData.append("ids", id);
      const result = await moderateProductReviewsAction(formData);
      setActionState(result);
      if (result.error) pushToast({ message: result.error, tone: "error" });
      if (result.success) {
        pushToast({ message: result.success, tone: "success" });
        setPage((current) => ({
          ...current,
          items: current.items.map((item) =>
            ids.includes(item.id) ? { ...item, status } : item,
          ),
        }));
        setSelected(new Set());
        router.refresh();
      }
      setHideConfirmIds(null);
      setSuspectPublishIds(null);
    });
  }

  function removePhoto(reviewId: string, photoId: string) {
    startTransition(async () => {
      const formData = new FormData();
      formData.set("photoId", photoId);
      const result = await deleteProductReviewPhotoAction(formData);
      if (result.error) pushToast({ message: result.error, tone: "error" });
      if (result.success) {
        pushToast({ message: result.success, tone: "success" });
        setPage((current) => ({
          ...current,
          items: current.items.map((item) =>
            item.id === reviewId
              ? { ...item, photos: item.photos.filter((photo) => photo.id !== photoId) }
              : item,
          ),
        }));
        router.refresh();
      }
    });
  }

  const empty = page.items.length === 0;

  return (
    <div data-component="ReviewsCms" className="grid gap-6">
      <AdminListWorkspace.Root>
        <AdminListWorkspace.Header
          tag="[ REVIEWS TABLE ]"
          title="Buyer reviews"
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <AdminButton
                variant="secondary"
                disabled={selected.size === 0 || isPending}
                onClick={() => requestPublish([...selected])}
              >
                Publish
              </AdminButton>
              <AdminButton
                variant="secondary"
                disabled={selected.size === 0 || isPending}
                onClick={() => runModerate([...selected], "PENDING")}
              >
                Pending
              </AdminButton>
              <AdminButton
                variant="danger"
                disabled={selected.size === 0 || isPending}
                onClick={() => setHideConfirmIds([...selected])}
              >
                Hide
              </AdminButton>
            </div>
          }
        />
        <AdminListWorkspace.Body>
          <AdminAlert message={actionState.error} />
          <div
            className="adm-inset-x grid gap-3 border-b py-4 md:grid-cols-3 xl:grid-cols-4"
            style={{ borderColor: "var(--adm-border)" }}
          >
            <AdminTextField
              label="Search"
              value={queryDraft}
              onChange={(event) => setQueryDraft(event.target.value)}
              onBlur={() => navigate({ ...state, q: queryDraft, page: "1" })}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  navigate({ ...state, q: queryDraft, page: "1" });
                }
              }}
              placeholder="Text, name, email, product"
            />
            <AdminSelectField
              label="Status"
              value={state.status}
              onChange={(event) =>
                navigate({
                  ...state,
                  status: event.target.value as AdminReviewsListState["status"],
                  page: "1",
                })
              }
            >
              {ADMIN_REVIEW_STATUS_OPTIONS.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </AdminSelectField>
            <AdminSelectField
              label="Product"
              value={state.product}
              onChange={(event) =>
                navigate({ ...state, product: event.target.value, page: "1" })
              }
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
                navigate({
                  ...state,
                  rating: event.target.value as AdminReviewsListState["rating"],
                  page: "1",
                })
              }
            >
              {ADMIN_REVIEW_RATING_OPTIONS.map((value) => (
                <option key={value} value={value}>
                  {value === "ALL" ? "All ratings" : `${value}★`}
                </option>
              ))}
            </AdminSelectField>
            <AdminSelectField
              label="Locale"
              value={state.locale}
              onChange={(event) =>
                navigate({
                  ...state,
                  locale: event.target.value as AdminReviewsListState["locale"],
                  page: "1",
                })
              }
            >
              {(
                ["ALL", ...localeTabs.map((tab) => tab.code)].filter(
                  (value, index, all) => all.indexOf(value) === index,
                ) as string[]
              ).map((value) => (
                <option key={value} value={value}>
                  {value === "ALL" ? "All locales" : value.toUpperCase()}
                </option>
              ))}
            </AdminSelectField>
            <AdminSelectField
              label="Sort"
              value={state.sort}
              onChange={(event) =>
                navigate({
                  ...state,
                  sort: event.target.value as AdminReviewsListState["sort"],
                  page: "1",
                })
              }
            >
              {ADMIN_REVIEW_SORT_OPTIONS.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </AdminSelectField>
            <AdminTextField
              label="From"
              type="date"
              value={state.from}
              onChange={(event) =>
                navigate({ ...state, from: event.target.value, page: "1" })
              }
            />
            <AdminTextField
              label="To"
              type="date"
              value={state.to}
              onChange={(event) =>
                navigate({ ...state, to: event.target.value, page: "1" })
              }
            />
          </div>

          <AdminEntityList.Root>
            <AdminEntityList.Header
              gridClassName={REVIEW_GRID}
              leading={
                <input
                  type="checkbox"
                  aria-label="Select all reviews on this page"
                  checked={page.items.length > 0 && selected.size === page.items.length}
                  onChange={toggleAll}
                />
              }
              columns={[
                { key: "product", label: "Product" },
                { key: "rating", label: "Rating" },
                { key: "locale", label: "Locale" },
                { key: "status", label: "Status" },
                { key: "review", label: "Review" },
                { key: "actions", label: "Actions", align: "end" },
              ]}
            />
            {empty ? (
              <div className="px-4 py-10 text-sm" style={{ color: "var(--adm-muted)" }}>
                No reviews match these filters.
              </div>
            ) : (
              page.items.map((item) => (
                <ReviewRow
                  key={item.id}
                  item={item}
                  localeTabs={localeTabs}
                  requiredTranslationLocales={requiredTranslationLocales}
                  selected={selected.has(item.id)}
                  onToggle={() => toggleId(item.id)}
                  pending={isPending}
                  onPublish={() => requestPublish([item.id])}
                  onPending={() => runModerate([item.id], "PENDING")}
                  onHide={() => setHideConfirmIds([item.id])}
                  onRemovePhoto={(photoId) => removePhoto(item.id, photoId)}
                  onItemChange={(next) =>
                    setPage((current) => ({
                      ...current,
                      items: current.items.map((row) =>
                        row.id === next.id ? next : row,
                      ),
                    }))
                  }
                />
              ))
            )}
          </AdminEntityList.Root>

          <div
            className="flex items-center justify-between gap-3 px-4 py-4 text-xs"
            style={{ color: "var(--adm-muted)" }}
          >
            <span>
              Page {page.page} · {page.total} total
            </span>
            <div className="flex gap-2">
              <AdminButton
                variant="secondary"
                disabled={page.page <= 1 || isPending}
                onClick={() => navigate({ ...state, page: String(page.page - 1) })}
              >
                Previous
              </AdminButton>
              <AdminButton
                variant="secondary"
                disabled={page.page * page.pageSize >= page.total || isPending}
                onClick={() => navigate({ ...state, page: String(page.page + 1) })}
              >
                Next
              </AdminButton>
            </div>
          </div>
        </AdminListWorkspace.Body>
      </AdminListWorkspace.Root>

      <AdminConfirmModal
        open={Boolean(hideConfirmIds)}
        title="Hide review?"
        description="Hidden reviews leave the storefront and JSON-LD aggregate. You can restore them to Pending or Published later."
        confirmLabel="Hide"
        tone="danger"
        pending={isPending}
        onCancel={() => setHideConfirmIds(null)}
        onConfirm={() => {
          if (hideConfirmIds) runModerate(hideConfirmIds, "HIDDEN");
        }}
      />
      <AdminConfirmModal
        open={Boolean(suspectPublishIds)}
        title="Publish flagged review?"
        description="One or more selected reviews have upload risk signals (duplicate image, rate pressure, etc.). Confirm only after a manual check."
        confirmLabel="Publish anyway"
        tone="danger"
        pending={isPending}
        onCancel={() => setSuspectPublishIds(null)}
        onConfirm={() => {
          if (suspectPublishIds) runModerate(suspectPublishIds, "PUBLISHED", true);
        }}
      />
    </div>
  );
}

function ReviewRow({
  item,
  localeTabs,
  requiredTranslationLocales,
  selected,
  onToggle,
  pending,
  onPublish,
  onPending,
  onHide,
  onRemovePhoto,
  onItemChange,
}: {
  item: AdminReviewListItem;
  localeTabs: AdminLocaleTab[];
  requiredTranslationLocales: readonly string[];
  selected: boolean;
  onToggle: () => void;
  pending: boolean;
  onPublish: () => void;
  onPending: () => void;
  onHide: () => void;
  onRemovePhoto: (photoId: string) => void;
  onItemChange: (next: AdminReviewListItem) => void;
}) {
  const tone =
    item.status === "PUBLISHED"
      ? "published"
      : item.status === "HIDDEN"
        ? "archived"
        : "pending";
  const translations = item.translations ?? [];
  const missing = missingReviewTranslationLocales(
    { locale: item.locale, title: item.title, body: item.body },
    translations,
    requiredTranslationLocales,
  );
  const publishBlocked = missing.length > 0;

  return (
    <div className="border-b" style={{ borderColor: "var(--adm-border)" }}>
      <AdminEntityList.Row gridClassName={REVIEW_GRID}>
        <input
          type="checkbox"
          aria-label={`Select review by ${item.authorName}`}
          checked={selected}
          onChange={onToggle}
        />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold" style={{ color: "var(--adm-ink)" }}>
            {item.productName}
          </p>
          <p className="mt-0.5 truncate text-xs" style={{ color: "var(--adm-muted)" }}>
            /{item.productSlug}
          </p>
        </div>
        <span className="text-sm tabular-nums">{item.rating}★</span>
        <span className="text-xs uppercase">{item.locale}</span>
        <AdminStatusBadge tone={tone}>{item.status}</AdminStatusBadge>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium" style={{ color: "var(--adm-ink)" }}>
            {item.title || "(no title)"}
          </p>
          <p className="mt-0.5 truncate text-xs" style={{ color: "var(--adm-muted)" }}>
            {item.authorName} · {item.authorEmail}
          </p>
          <p className="mt-1 line-clamp-2 text-xs" style={{ color: "var(--adm-muted)" }}>
            {item.body || "—"}
          </p>
          {publishBlocked ? (
            <p className="mt-1 text-xs" style={{ color: "var(--adm-danger-ink)" }}>
              Fill translations: {missing.map((code) => code.toUpperCase()).join(", ")}
            </p>
          ) : null}
          {(item.signals?.length ?? 0) > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1">
              {[...new Set(item.signals.map((signal) => signal.signal))].map((signal) => {
                const meta =
                  REVIEW_UPLOAD_SIGNAL_LABELS[
                    signal as keyof typeof REVIEW_UPLOAD_SIGNAL_LABELS
                  ];
                return (
                  <AdminSignalChip
                    key={signal}
                    label={meta?.en ?? signal}
                    tooltip={meta?.en ?? signal}
                    tone="warn"
                    icon={<span aria-hidden="true">!</span>}
                    value={meta?.short ?? signal}
                  />
                );
              })}
            </div>
          ) : null}
          {(item.photos?.length ?? 0) > 0 ? (
            <ul className="mt-2 flex flex-wrap gap-2">
              {item.photos.map((photo) => (
                <li key={photo.id} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/admin/api/review-photo/${encodeURIComponent(photo.id)}`}
                    alt=""
                    width={64}
                    height={64}
                    className="size-16 object-cover"
                  />
                  <button
                    type="button"
                    className="absolute right-0 top-0 bg-background/90 px-1 text-[10px]"
                    onClick={() => onRemovePhoto(photo.id)}
                    disabled={pending}
                    aria-label={`Remove photo ${photo.position + 1}`}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-nowrap items-center justify-start gap-1 xl:justify-end">
          <AdminIconButton
            label="Publish"
            tooltip={
              publishBlocked
                ? `Fill translations: ${missing.map((code) => code.toUpperCase()).join(", ")}`
                : (item.signals?.length ?? 0) > 0
                  ? "Flagged upload — confirm before publish"
                  : "Publish to storefront"
            }
            onClick={onPublish}
            disabled={pending || publishBlocked}
          >
            <Upload className="size-3.5" aria-hidden="true" />
          </AdminIconButton>
          <AdminIconButton label="Pending" tooltip="Return to pending" onClick={onPending} disabled={pending}>
            <RotateCcw className="size-3.5" aria-hidden="true" />
          </AdminIconButton>
          <AdminIconButton label="Hide" tooltip="Hide from storefront" onClick={onHide} disabled={pending}>
            <EyeOff className="size-3.5" aria-hidden="true" />
          </AdminIconButton>
        </div>
      </AdminEntityList.Row>
      <div className="adm-inset-x pb-4">
        <ReviewTranslationCard
          item={{ ...item, translations }}
          localeTabs={localeTabs}
          requiredTranslationLocales={requiredTranslationLocales}
          onItemChange={onItemChange}
        />
      </div>
    </div>
  );
}
