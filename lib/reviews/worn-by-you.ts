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

type StorefrontReviews = ProductReviewsData & { productIds: Record<string, string> };
type ListedProducts = ReadonlyArray<{ id: string; slug: string; title: string; image: string }>;

/** Reviews of products that are not listed are dropped (no page to link to). */
function joinListedReviews(
  data: StorefrontReviews | null | undefined,
  products: ListedProducts,
): WornByYouReview[] {
  const byId = new Map(products.map((product) => [product.id, product]));
  return (data?.reviews ?? []).flatMap((review) => {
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
}

/** Home / About index, newest first. Null below the minimum (callers must render nothing). */
export function toWornByYouReviews(
  data: StorefrontReviews | null | undefined,
  products: ListedProducts,
): WornByYouReview[] | null {
  const rows = joinListedReviews(data, products);
  return rows.length < WORN_BY_YOU_MIN_REVIEWS ? null : rows.slice(0, WORN_BY_YOU_MAX_ROWS);
}

/**
 * Up to three reviews for a product page without its own: best rating first,
 * then the more detailed text (length stops counting at 200 characters), then
 * the newest. One per sender, matched on the first name visitors see.
 */
export function pickBestReviews(
  data: StorefrontReviews | null | undefined,
  products: ListedProducts,
): WornByYouReview[] {
  const detail = (review: WornByYouReview) => Math.min(review.quote.trim().length, 200);
  const senders = new Set<string>();
  return joinListedReviews(data, products)
    .filter((review) => review.quote.trim())
    .sort((a, b) => b.rating - a.rating || detail(b) - detail(a))
    .filter((review) => {
      const sender = review.authorFirstName.toLowerCase() || review.id;
      return !senders.has(sender) && senders.add(sender);
    })
    .slice(0, 3);
}
