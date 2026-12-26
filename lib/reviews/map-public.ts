import type { ProductReview, ProductReviewStatus } from "@prisma/client";

import { aggregatePublishedReviews } from "@/lib/reviews/aggregate";
import type { ProductReviewsData, PublicProductReview } from "@/lib/reviews/public";
import { reviewCopyIn, reviewLanguage } from "@/lib/reviews/translations";

type ReviewTranslationRow = {
  locale: string;
  title: string;
  body: string;
};

type ReviewPhotoRow = {
  id: string;
  width: number;
  height: number;
};

type ReviewRow = Pick<
  ProductReview,
  | "id"
  | "rating"
  | "title"
  | "body"
  | "authorName"
  | "status"
  | "verifiedPurchase"
  | "createdAt"
  | "locale"
  | "localeConfirmed"
> & {
  translations?: ReviewTranslationRow[];
  photos?: ReviewPhotoRow[];
};

function toPublicReview(
  row: ReviewRow,
  visitorLocale?: string | null,
): PublicProductReview {
  const language = reviewLanguage(row);
  const translation =
    visitorLocale && visitorLocale !== language
      ? reviewCopyIn({ ...row, translations: row.translations ?? [] }, visitorLocale)
      : null;

  // Keep raw text — React escapes on render; JSON-LD uses safeJsonLd (\\u003c).
  // Photos: public id only (served via /media/review-photo/<id>); never storage keys or filenames.
  const photos = (row.photos ?? []).map((photo) => ({
    id: photo.id,
    width: photo.width,
    height: photo.height,
  }));

  return {
    id: row.id,
    rating: row.rating,
    title: row.title,
    body: row.body,
    language,
    translation,
    authorDisplayName: row.authorName,
    verificationStatus: row.verifiedPurchase ? "verified_buyer" : "unverified",
    merchantReply: "",
    merchantRepliedAt: null,
    photos,
  };
}

/**
 * Map DB rows → storefront payload. Only PUBLISHED reviews are listed.
 * Title and body are always the buyer's own words. Pass `visitorLocale` to add
 * the translation a visitor can switch to; omit it for JSON-LD.
 */
export function toProductReviewsData(
  rows: Array<ReviewRow & { status: ProductReviewStatus }>,
  visitorLocale?: string | null,
): ProductReviewsData {
  const { average, count } = aggregatePublishedReviews(rows);
  const reviews = rows
    .filter((row) => row.status === "PUBLISHED")
    .map((row) => toPublicReview(row, visitorLocale));
  return { reviews, average, count };
}

/** Guard: ensure a value never carries authorEmail into public surfaces. */
export function assertNoAuthorEmail(value: unknown): void {
  if (value == null || typeof value !== "object") return;
  if ("authorEmail" in (value as object)) {
    throw new Error("authorEmail must never appear on storefront or JSON-LD payloads");
  }
  if (Array.isArray(value)) {
    for (const item of value) assertNoAuthorEmail(item);
    return;
  }
  for (const nested of Object.values(value as Record<string, unknown>)) {
    if (nested && typeof nested === "object") assertNoAuthorEmail(nested);
  }
}
