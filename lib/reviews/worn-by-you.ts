import type { ProductReviewsData, PublicReviewPhoto } from "@/lib/reviews/public";
import { REVIEW_PHOTO_PUBLIC_PATH } from "@/lib/reviews/photo-config";

/** Minimum published reviews before the storefront strip renders. */
export const WORN_BY_YOU_MIN_REVIEWS = 3;

/** Cap RSC → client serialization for the horizontal strip. */
export const WORN_BY_YOU_MAX_TILES = 12;

/** Minimal RSC → client payload for the Worn by you strip. No email, no last name. */
export type WornByYouReview = {
  id: string;
  title: string;
  body: string;
  authorFirstName: string;
  photo: Pick<PublicReviewPhoto, "id" | "width" | "height"> | null;
};

/** First token only — never last names or email. Empty when no usable name. */
export function reviewAuthorFirstName(displayName: string): string {
  return displayName.trim().split(/\s+/).filter(Boolean)[0] ?? "";
}

export function reviewPhotoPublicSrc(photoId: string): string {
  return `${REVIEW_PHOTO_PUBLIC_PATH}/${encodeURIComponent(photoId)}`;
}

/**
 * Map published storefront reviews into strip items.
 * Returns null when there are fewer than WORN_BY_YOU_MIN_REVIEWS items
 * (callers must render nothing).
 */
export function toWornByYouReviews(
  data: ProductReviewsData | null | undefined,
): WornByYouReview[] | null {
  const reviews = data?.reviews ?? [];
  if (reviews.length < WORN_BY_YOU_MIN_REVIEWS) return null;

  return reviews.slice(0, WORN_BY_YOU_MAX_TILES).map((review) => {
    const leadPhoto = review.photos?.[0] ?? null;
    return {
      id: review.id,
      title: review.title,
      body: review.body,
      authorFirstName: reviewAuthorFirstName(review.authorDisplayName),
      photo: leadPhoto
        ? { id: leadPhoto.id, width: leadPhoto.width, height: leadPhoto.height }
        : null,
    };
  });
}
