import type { ProductReviewsData } from "@/lib/reviews/public";

/** Minimum published reviews before the storefront index renders. */
export const WORN_BY_YOU_MIN_REVIEWS = 3;

/** Rows shown in the index. */
export const WORN_BY_YOU_MAX_ROWS = 6;

/** Minimal RSC → client payload. No email, no last name, no customer photo. */
export type WornByYouReview = {
  id: string;
  quote: string;
  authorFirstName: string;
  rating: number;
  product: { slug: string; title: string; image: string };
};

/** First token only — never last names or email. Empty when no usable name. */
export function reviewAuthorFirstName(displayName: string): string {
  return displayName.trim().split(/\s+/).filter(Boolean)[0] ?? "";
}

/**
 * Join published reviews with the storefront listing. Reviews of products that
 * are not listed are dropped (no page to link to). Returns null below the
 * minimum (callers must render nothing).
 */
export function toWornByYouReviews(
  data: (ProductReviewsData & { productIds: Record<string, string> }) | null | undefined,
  products: ReadonlyArray<{ id: string; slug: string; title: string; image: string }>,
): WornByYouReview[] | null {
  const byId = new Map(products.map((product) => [product.id, product]));
  const rows = (data?.reviews ?? []).flatMap((review) => {
    const product = byId.get(data!.productIds[review.id]);
    if (!product) return [];
    return [{
      id: review.id,
      quote: review.body || review.title,
      authorFirstName: reviewAuthorFirstName(review.authorDisplayName),
      rating: review.rating,
      product: { slug: product.slug, title: product.title, image: product.image },
    }];
  });
  return rows.length < WORN_BY_YOU_MIN_REVIEWS ? null : rows.slice(0, WORN_BY_YOU_MAX_ROWS);
}
