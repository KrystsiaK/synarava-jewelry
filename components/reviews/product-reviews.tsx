"use client";

import { useEffect, useRef, useState, useTransition } from "react";

import type { ProductReviewActionState } from "@/app/actions/product-reviews";
import {
  ReviewDraftCard,
  type ReviewDraftCardModel,
} from "@/components/reviews/review-draft-card";
import { ReviewForm } from "@/components/reviews/review-form";
import { ReviewStars } from "@/components/reviews/review-stars";
import type { Locale } from "@/lib/i18n/locales";
import { useTranslations } from "@/lib/i18n/context";
import {
  draftsForProduct,
  fileToDraftThumb,
  removeReviewDraft,
  saveReviewDraft,
} from "@/lib/reviews/draft-storage";
import { REVIEW_PHOTO_TRANSPORT } from "@/lib/reviews/photo-config";
import type { ProductReviewsData, ViewerPendingDraft } from "@/lib/reviews/public";
import { DisplayHeading } from "@/components/ui";

export type { ViewerPendingDraft };

const initialState: ProductReviewActionState = {};

export function ProductReviews({
  productSlug,
  locale,
  data,
  formTimingToken,
  viewerPendingDrafts = [],
}: {
  productSlug: string;
  locale: Locale;
  data: ProductReviewsData;
  formTimingToken: string;
  viewerPendingDrafts?: ViewerPendingDraft[];
}) {
  const { t, plural } = useTranslations();
  const [state, setState] = useState<ProductReviewActionState>(initialState);
  const [pending, startTransition] = useTransition();
  const [selectedRating, setSelectedRating] = useState(0);
  const [formResetKey, setFormResetKey] = useState(0);
  const [photoResetToken, setPhotoResetToken] = useState(0);
  const [showThanks, setShowThanks] = useState(false);
  const [thanksNotice, setThanksNotice] = useState<"success" | "pendingModeration" | null>(
    null,
  );
  const [deviceDrafts, setDeviceDrafts] = useState<ReviewDraftCardModel[]>([]);
  const photoFilesRef = useRef<File[]>([]);

  const displayedAverage = state.average ?? data.average;
  const displayedCount = state.count ?? data.count;
  const displayedReviews = state.reviews ?? data.reviews;
  const publishedIds = new Set(displayedReviews.map((review) => review.id));

  useEffect(() => {
    const local = draftsForProduct(productSlug, publishedIds).map((draft) => ({
      id: draft.reviewId,
      rating: draft.rating,
      title: draft.title,
      body: draft.body,
      authorName: draft.authorName,
      createdAt: draft.createdAt,
      photos: draft.thumbs.map((src) => ({ src })),
      visibility: "device" as const,
    }));
    // Client-only localStorage hydrate; publishedIds derived from displayedReviews.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is unavailable during SSR
    setDeviceDrafts(local);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- published id set from reviews only
  }, [productSlug, displayedReviews]);

  const accountDrafts: ReviewDraftCardModel[] = viewerPendingDrafts
    .filter((draft) => !publishedIds.has(draft.id))
    .map((draft) => ({
      id: draft.id,
      rating: draft.rating,
      title: draft.title,
      body: draft.body,
      authorName: draft.authorName,
      createdAt: draft.createdAt,
      photos: draft.photos.map((photo) => ({ id: photo.id })),
      visibility: "account" as const,
    }));

  // Prefer account draft for the same reviewId over device copy.
  const accountIds = new Set(accountDrafts.map((draft) => draft.id));
  const drafts = [
    ...accountDrafts,
    ...deviceDrafts.filter((draft) => !accountIds.has(draft.id)),
  ];

  function formAction(formData: FormData) {
    // Single source of truth: File[] from the photo field, not the nameless picker.
    formData.delete("photos");
    for (const file of photoFilesRef.current) {
      formData.append("photos", file);
    }
    if (photoFilesRef.current.length === 0) {
      formData.delete("photosConsent");
    }

    startTransition(async () => {
      try {
        const response = await fetch(REVIEW_PHOTO_TRANSPORT.path, {
          method: "POST",
          body: formData,
        });
        const payload = (await response.json()) as ProductReviewActionState & {
          reviewId?: string;
        };
        setState(payload);

        const ok =
          payload.notice === "success" || payload.notice === "pendingModeration";
        if (!ok) {
          // Validation / transport errors keep fields and photos.
          return;
        }

        const authorName = String(formData.get("authorName") ?? "");
        const title = String(formData.get("title") ?? "");
        const body = String(formData.get("body") ?? "");
        const rating = Number(formData.get("rating") ?? selectedRating);

        const filesForThumbs = [...photoFilesRef.current];
        setSelectedRating(0);
        setFormResetKey((key) => key + 1);
        setPhotoResetToken((token) => token + 1);
        setShowThanks(true);
        setThanksNotice(payload.notice === "success" ? "success" : "pendingModeration");
        photoFilesRef.current = [];

        if (payload.reviewId && !viewerPendingDrafts.some((d) => d.id === payload.reviewId)) {
          const thumbs = (
            await Promise.all(filesForThumbs.map((file) => fileToDraftThumb(file)))
          )
            .filter((thumb): thumb is string => Boolean(thumb))
            .slice(0, 3);

          saveReviewDraft({
            reviewId: payload.reviewId,
            productSlug,
            rating: Number.isFinite(rating) && rating >= 1 ? rating : 5,
            title,
            body,
            authorName: authorName || "Customer",
            createdAt: new Date().toISOString(),
            thumbs,
          });
          setDeviceDrafts((current) => [
            {
              id: payload.reviewId!,
              rating: Number.isFinite(rating) && rating >= 1 ? rating : 5,
              title,
              body,
              authorName: authorName || "Customer",
              createdAt: new Date().toISOString(),
              photos: thumbs.map((src) => ({ src })),
              visibility: "device",
            },
            ...current.filter((draft) => draft.id !== payload.reviewId),
          ]);
        }
      } catch {
        setState({ notice: "publishFailed" });
      }
    });
  }

  return (
    <section
      id="reviews"
      data-component="ProductReviews"
      className="scroll-mt-24 border-y border-foreground/10 bg-surface py-16 md:py-24"
    >
      <div className="site-shell">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)] lg:gap-16">
          <div>
            <DisplayHeading
              as="h2"
              text={t("reviews.title")}
              className="text-[clamp(2.1rem,4vw,3.8rem)] leading-[1.12]"
            />
            <div className="mt-5 flex items-center gap-3">
              {displayedAverage == null ? (
                <span className="text-sm text-foreground/58">{t("reviews.noRatings")}</span>
              ) : (
                <>
                  <span className="font-serif text-3xl tabular-nums">
                    {displayedAverage.toFixed(1)}
                  </span>
                  <ReviewStars
                    rating={displayedAverage}
                    label={plural("reviews.star", displayedAverage)}
                  />
                  <span className="text-sm text-foreground/58">
                    {plural("reviews.count", displayedCount)}
                  </span>
                </>
              )}
            </div>

            <div className="mt-8 border-t border-foreground/12 pt-8">
              <ReviewForm
                productSlug={productSlug}
                locale={locale}
                state={state}
                formAction={formAction}
                pending={pending}
                selectedRating={selectedRating}
                onSelectRating={setSelectedRating}
                formTimingToken={formTimingToken}
                formResetKey={formResetKey}
                photoResetToken={photoResetToken}
                showThanks={showThanks}
                thanksNotice={thanksNotice}
                onFilesChange={(files) => {
                  photoFilesRef.current = files;
                }}
                onResumeEditing={() => {
                  if (showThanks) setShowThanks(false);
                }}
              />
            </div>
          </div>

          <div className="grid content-start gap-6">
            {drafts.map((draft) => (
              <ReviewDraftCard
                key={`draft-${draft.id}`}
                draft={draft}
                locale={locale}
                onHide={
                  draft.visibility === "device"
                    ? () => {
                        removeReviewDraft(draft.id);
                        setDeviceDrafts((current) =>
                          current.filter((item) => item.id !== draft.id),
                        );
                      }
                    : undefined
                }
              />
            ))}
            {displayedReviews.length === 0 && drafts.length === 0 ? (
              <div className="border-t border-foreground/14 py-8">
                <p className="font-serif text-2xl">{t("reviews.firstTitle")}</p>
                <p className="mt-3 max-w-md text-sm leading-6 text-foreground/58">
                  {t("reviews.firstBody")}
                </p>
              </div>
            ) : (
              displayedReviews.map((review) => (
                <article key={review.id} className="border-t border-foreground/14 py-6 first:pt-0">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <ReviewStars
                      rating={review.rating}
                      label={plural("reviews.star", review.rating)}
                    />
                    <time
                      className="text-xs tabular-nums text-foreground/42"
                      dateTime={review.submittedAt}
                    >
                      {new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(
                        new Date(review.submittedAt),
                      )}
                    </time>
                  </div>
                  {review.title ? (
                    <h3 className="mt-4 font-serif text-2xl">{review.title}</h3>
                  ) : null}
                  {review.body ? (
                    <p className="mt-3 max-w-[68ch] text-sm leading-7 text-foreground/72">
                      {review.body}
                    </p>
                  ) : null}
                  {review.photos && review.photos.length > 0 ? (
                    <ul className="mt-4 flex flex-wrap gap-2">
                      {review.photos.map((photo) => (
                        <li key={photo.id}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={`/media/review-photo/${encodeURIComponent(photo.id)}`}
                            alt={review.title || t("reviews.title")}
                            width={96}
                            height={96}
                            loading="lazy"
                            decoding="async"
                            className="size-24 object-cover"
                          />
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-foreground/50">
                    <span className="font-semibold text-foreground/72">
                      {review.authorDisplayName}
                    </span>
                    {review.verificationStatus === "verified_buyer" ? (
                      <span className="border border-foreground/16 px-2 py-1">
                        {t("reviews.verifiedBuyer")}
                      </span>
                    ) : null}
                  </div>
                  {review.merchantReply ? (
                    <div className="mt-5 border-l border-couture-red/55 pl-4">
                      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-foreground/52">
                        {t("reviews.merchantReply")}
                      </p>
                      <p className="mt-2 text-sm leading-6 text-foreground/68">
                        {review.merchantReply}
                      </p>
                    </div>
                  ) : null}
                </article>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
