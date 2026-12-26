"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import Link from "next/link";

import type { ProductReviewActionState } from "@/app/actions/product-reviews";
import {
  ReviewDraftCard,
  type ReviewDraftCardModel,
} from "@/components/reviews/review-draft-card";
import { ReviewForm } from "@/components/reviews/review-form";
import { ReviewStars } from "@/components/reviews/review-stars";
import type { Locale } from "@/lib/i18n/locales";
import { useTranslations } from "@/lib/i18n/context";
import { localeTag } from "@/lib/i18n/format";
import {
  draftsForProduct,
  fileToDraftThumb,
  removeReviewDraft,
  saveReviewDraft,
} from "@/lib/reviews/draft-storage";
import { REVIEW_PHOTO_TRANSPORT } from "@/lib/reviews/photo-config";
import type { ProductReviewsData, PublicProductReview, ViewerPendingDraft } from "@/lib/reviews/public";
import type { WornByYouReview } from "@/lib/reviews/worn-by-you";
import { localePath } from "@/lib/i18n/routing";
import { ArtifactButton, DisplayHeading } from "@/components/ui";

export type { ViewerPendingDraft };

const initialState: ProductReviewActionState = {};

const CARD_CLASS =
  "flex w-[17.5rem] shrink-0 snap-start flex-col bg-white p-5 [html[data-theme=dark]_&]:bg-background lg:w-[calc((100%_-_2.5rem)/3)] lg:p-6";

/** The buyer's own words, with the translation one tap away. */
function ReviewText({ review, locale }: { review: PublicProductReview; locale: Locale }) {
  const { t } = useTranslations();
  const [showTranslation, setShowTranslation] = useState(false);
  const { translation, language } = review;
  const copy = showTranslation && translation ? translation : review;
  return (
    <>
      <div lang={copy === translation ? locale : language} aria-live="polite">
        {copy.title ? (
          <h3 className="mt-3 font-serif text-xl leading-tight">{copy.title}</h3>
        ) : null}
        {copy.body ? (
          <p className="mt-2 text-sm leading-6 text-foreground/80">{copy.body}</p>
        ) : null}
      </div>
      {translation && language ? (
        <p className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-foreground/68">
          <button
            type="button"
            className="py-2 underline underline-offset-4 transition-colors hover:text-couture-red"
            onClick={() => setShowTranslation((shown) => !shown)}
          >
            {t(showTranslation ? "reviews.showOriginal" : "reviews.seeTranslation")}
          </button>
          {showTranslation ? (
            <span>
              {t("reviews.translatedFrom", {
                language:
                  new Intl.DisplayNames(localeTag(locale), { type: "language" }).of(language) ?? language,
              })}
            </span>
          ) : null}
        </p>
      ) : null}
    </>
  );
}

export function ProductReviews({
  productSlug,
  locale,
  data,
  otherReviews = null,
  formTimingToken,
  viewerPendingDrafts = [],
}: {
  productSlug: string;
  locale: Locale;
  data: ProductReviewsData;
  /** Reviews of other pieces, used only while this one has none of its own. */
  otherReviews?: WornByYouReview[] | null;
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
  const [formOpen, setFormOpen] = useState(false);
  const formId = useId();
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

  const showOthers = displayedReviews.length === 0 && (otherReviews?.length ?? 0) > 0;

  return (
    <section
      id="reviews"
      data-component="ProductReviews"
      className="order-3 scroll-mt-24 bg-surface py-8 lg:py-14"
    >
      <div className="site-shell grid gap-y-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-y-7">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <DisplayHeading
            as="h2"
            text={t(showOthers ? "reviews.otherPiecesTitle" : "reviews.title")}
            className="text-[1.7rem] leading-[1.1] lg:text-[2.6rem]"
          />
          {displayedAverage == null ? null : (
            <div className="flex items-center gap-2.5">
              <span className="font-serif text-2xl tabular-nums">{displayedAverage.toFixed(1)}</span>
              <ReviewStars
                rating={displayedAverage}
                label={plural("reviews.star", displayedAverage)}
              />
              <span className="text-sm text-foreground/68">
                {plural("reviews.count", displayedCount)}
              </span>
            </div>
          )}
        </div>

        {drafts.length + displayedReviews.length > 0 || showOthers ? (
          <ul className="-mx-5 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-1 md:mx-0 md:scroll-px-0 md:px-0 lg:col-span-2 lg:gap-5">
            {drafts.map((draft) => (
              <li key={`draft-${draft.id}`} className="w-[17.5rem] shrink-0 snap-start lg:w-[calc((100%_-_2.5rem)/3)]">
                <ReviewDraftCard
                  draft={draft}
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
              </li>
            ))}
            {displayedReviews.map((review) => (
              <li key={review.id} className={CARD_CLASS}>
                <ReviewStars rating={review.rating} label={plural("reviews.star", review.rating)} />
                <ReviewText review={review} locale={locale} />
                {review.photos && review.photos.length > 0 ? (
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {review.photos.map((photo) => (
                      <li key={photo.id}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={`/media/review-photo/${encodeURIComponent(photo.id)}`}
                          alt={review.title || t("reviews.title")}
                          width={72}
                          height={72}
                          loading="lazy"
                          decoding="async"
                          className="size-[4.5rem] object-cover"
                        />
                      </li>
                    ))}
                  </ul>
                ) : null}
                {review.merchantReply ? (
                  <div className="mt-4 border-l border-couture-red/55 pl-3">
                    <p className="text-xs font-semibold text-foreground/68">
                      {t("reviews.merchantReply")}
                    </p>
                    <p className="mt-1 text-sm leading-6 text-foreground/72">
                      {review.merchantReply}
                    </p>
                  </div>
                ) : null}
                <p className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-4 text-xs text-foreground/68">
                  <span className="font-semibold text-foreground">{review.authorDisplayName}</span>
                  {review.verificationStatus === "verified_buyer" ? (
                    <span>{t("reviews.verifiedBuyer")}</span>
                  ) : null}
                </p>
              </li>
            ))}
            {showOthers
              ? otherReviews?.map((review) => (
                  <li key={review.id} className={CARD_CLASS}>
                    <ReviewStars rating={review.rating} label={plural("reviews.star", review.rating)} />
                    <p className="mt-2 text-sm leading-6 text-foreground/80">{review.quote}</p>
                    <p className="mt-auto pt-4 text-xs text-foreground/68">
                      {review.authorFirstName ? (
                        <>
                          <span className="font-semibold text-foreground">{review.authorFirstName}</span>
                          {" · "}
                        </>
                      ) : null}
                      <Link
                        href={localePath(locale, `/products/${review.product.slug}`)}
                        className="underline-offset-4 hover:text-couture-red hover:underline"
                      >
                        {review.product.title}
                      </Link>
                    </p>
                  </li>
                ))
              : null}
          </ul>
        ) : (
          <p className="text-sm text-foreground/68 lg:col-span-2">{t("reviews.firstTitle")}</p>
        )}

        <ArtifactButton
          type="button"
          variant="secondary"
          size="md"
          className="lg:col-start-2 lg:row-start-1"
          aria-expanded={formOpen}
          aria-controls={formId}
          onClick={() => setFormOpen((open) => !open)}
        >
          {t("reviews.write")}
        </ArtifactButton>

        {/* Stays mounted while closed so a half-written review survives. */}
        <div id={formId} hidden={!formOpen} className="max-w-2xl pt-3 lg:col-span-2">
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
    </section>
  );
}
