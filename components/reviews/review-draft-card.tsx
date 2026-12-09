"use client";

import { REVIEW_PHOTO_ACCOUNT_PATH } from "@/lib/reviews/photo-config";
import { useTranslations } from "@/lib/i18n/context";
import type { Locale } from "@/lib/i18n/locales";
import { ReviewStars } from "@/components/reviews/review-stars";

export type ReviewDraftCardModel = {
  id: string;
  rating: number;
  title: string;
  body: string;
  authorName: string;
  createdAt: string;
  /** Server photo ids (signed-in) or data-URL thumbs (anonymous). */
  photos: Array<{ id?: string; src?: string }>;
  visibility: "account" | "device";
};

export function ReviewDraftCard({
  draft,
  locale,
  onHide,
}: {
  draft: ReviewDraftCardModel;
  locale: Locale;
  onHide?: () => void;
}) {
  const { t, plural } = useTranslations();

  return (
    <article
      data-testid="review-draft-card"
      className="border border-dashed border-couture-red bg-couture-red/[0.04] px-4 py-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <ReviewStars rating={draft.rating} label={plural("reviews.star", draft.rating)} />
          <span className="border border-couture-red/40 bg-background px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-couture-red">
            {t("reviews.draft.pendingBadge")}
          </span>
        </div>
        <time className="text-xs tabular-nums text-foreground/42" dateTime={draft.createdAt}>
          {new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(draft.createdAt))}
        </time>
      </div>
      {draft.title ? <h3 className="mt-4 font-serif text-2xl">{draft.title}</h3> : null}
      {draft.body ? (
        <p className="mt-3 max-w-[68ch] text-sm leading-7 text-foreground/72">{draft.body}</p>
      ) : null}
      {draft.photos.length > 0 ? (
        <ul className="mt-4 flex flex-wrap gap-2">
          {draft.photos.map((photo, index) => {
            const src =
              photo.src ??
              (photo.id
                ? `${REVIEW_PHOTO_ACCOUNT_PATH}/${encodeURIComponent(photo.id)}`
                : null);
            if (!src) return null;
            return (
              <li key={photo.id ?? `thumb-${index}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={src}
                  alt=""
                  width={96}
                  height={96}
                  loading="lazy"
                  decoding="async"
                  className="size-24 object-cover"
                />
              </li>
            );
          })}
        </ul>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-foreground/55">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold text-foreground/72">{draft.authorName}</span>
          <span>
            {draft.visibility === "account"
              ? t("reviews.draft.visibilityAccount")
              : t("reviews.draft.visibilityDevice")}
          </span>
        </div>
        {onHide ? (
          <button
            type="button"
            className="min-h-11 underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-couture-red"
            onClick={onHide}
            aria-label={t("reviews.draft.hideAria")}
          >
            {t("reviews.draft.hide")}
          </button>
        ) : null}
      </div>
    </article>
  );
}
