import type { ProductReviewsData } from "@/lib/reviews/public";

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

/** Drops reviews without text and those of products that are not listed (no page to link to). */
function joinListedReviews(
  data: StorefrontReviews | null | undefined,
  products: ListedProducts,
): WornByYouReview[] {
  const byId = new Map(products.map((product) => [product.id, product]));
  return (data?.reviews ?? []).flatMap((review) => {
    const product = byId.get(data!.productIds[review.id]);
    const quote = (review.body || review.title).trim();
    if (!product || !quote) return [];
    return [{
      id: review.id,
      quote,
      authorFirstName: reviewAuthorFirstName(review.authorDisplayName),
      rating: review.rating,
      product: { slug: product.slug, title: product.title, image: product.image },
    }];
  });
}

/**
 * The best reviews for Home, About and products without their own: best rating first,
 * then the more detailed text (length stops counting at 200 characters), then
 * the newest. One per sender, matched on the first name visitors see.
 */
export function pickBestReviews(
  data: StorefrontReviews | null | undefined,
  products: ListedProducts,
  limit = 3,
): WornByYouReview[] {
  const detail = (review: WornByYouReview) => Math.min(review.quote.length, 200);
  const senders = new Set<string>();
  return joinListedReviews(data, products)
    .sort((a, b) => b.rating - a.rating || detail(b) - detail(a))
    .filter((review) => {
      const sender = review.authorFirstName.toLowerCase() || review.id;
      return !senders.has(sender) && senders.add(sender);
    })
    .slice(0, limit);
}
