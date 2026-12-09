/**
 * Storefront / JSON-LD review shape. Never includes authorEmail.
 * Photo URLs are derived as /media/review-photo/<id> — never raw storage keys.
 */
export type PublicReviewPhoto = {
  id: string;
  width: number;
  height: number;
};

export type PublicProductReview = {
  id: string;
  rating: number;
  title: string;
  body: string;
  authorDisplayName: string;
  submittedAt: string;
  verificationStatus: "verified_buyer" | "unverified";
  merchantReply: string;
  merchantRepliedAt: string | null;
  /** Present on storefront display payload; omit/empty for JSON-LD. */
  photos?: PublicReviewPhoto[];
};

export type ProductReviewsData = {
  reviews: PublicProductReview[];
  average: number | null;
  count: number;
};

export const EMPTY_PRODUCT_REVIEWS: ProductReviewsData = {
  reviews: [],
  average: null,
  count: 0,
};
