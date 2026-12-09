/**
 * Single config for anonymous review photo uploads.
 * All limits are enforced on the server; client checks are UX only.
 */

export const REVIEW_PHOTO_FIELD = "photos" as const;

export const REVIEW_PHOTO_LIMITS = {
  maxFiles: 3,
  maxBytesPerFile: 5 * 1024 * 1024,
  maxBytesTotal: 12 * 1024 * 1024,
  /** Multipart overhead + text fields on top of photo bytes. */
  maxRequestBodyBytes: 13 * 1024 * 1024,
  maxLongEdgePx: 1600,
  maxInputPixels: 25_000_000,
  minShortEdgePx: 64,
  webpQuality: 82,
  allowedFormats: ["jpeg", "png", "webp"] as const,
} as const;

/**
 * Measured platform body caps (do not raise global serverActions.bodySizeLimit):
 * - next.config experimental.serverActions.bodySizeLimit = 12mb
 * - next.config experimental.proxyClientMaxBodySize = 12mb (admin SA proxy)
 * Photo submits use POST /api/reviews (route handler) so SA limit is unchanged.
 * Body is stream-capped at maxRequestBodyBytes (Content-Length is a fast-path only).
 */
export const REVIEW_PHOTO_TRANSPORT = {
  path: "/api/reviews",
  measuredServerActionsBodyLimit: "12mb",
  measuredProxyClientMaxBodySize: "12mb",
  chosenPath: "route-handler" as const,
  rationale:
    "12 MB photo budget + multipart/text exceeds the 12mb Server Action cap; a dedicated route keeps the global SA limit unchanged.",
} as const;

/** Public storefront bytes (PUBLISHED only). */
export const REVIEW_PHOTO_PUBLIC_PATH = "/media/review-photo" as const;
/** Signed-in author draft thumbs — customer session required; never public. */
export const REVIEW_PHOTO_ACCOUNT_PATH = "/account/review-photo" as const;
/** Admin moderation thumbnails — under /admin so path=/admin cookies apply. */
export const REVIEW_PHOTO_ADMIN_PATH = "/admin/api/review-photo" as const;

export const REVIEW_PHOTO_RATE_LIMITS = {
  /** Uploads (with ≥1 photo) per IP per day. */
  ipUploadsMax: 10,
  ipUploadsWindowMs: 24 * 60 * 60 * 1000,
  /** Uploads per email per day. */
  emailUploadsMax: 5,
  emailUploadsWindowMs: 24 * 60 * 60 * 1000,
  /** Global photo count cap per day. */
  globalPhotosMax: 200,
  globalPhotosWindowMs: 24 * 60 * 60 * 1000,
  /** Approximate daily storage budget (sum of encoded WebP bytes). */
  globalStorageBytesMax: 500 * 1024 * 1024,
  globalStorageWindowMs: 24 * 60 * 60 * 1000,
  /** Failed validation attempts per IP before temporary block. */
  ipRejectsMax: 15,
  ipRejectsWindowMs: 60 * 60 * 1000,
  /** Block duration after reject flood (rate-limit bucket). */
  ipBlockMax: 1,
  ipBlockWindowMs: 60 * 60 * 1000,
  /** Form must stay open at least this long before submit. */
  minFormOpenMs: 3_000,
  maxFormOpenMs: 24 * 60 * 60 * 1000,
} as const;

export type ReviewUploadSignalType =
  | "duplicate_sha256"
  | "mime_mismatch"
  | "polyglot_or_bomb"
  | "too_fast"
  | "rate_limited"
  | "ip_reject_flood"
  | "consent_missing"
  | "invalid_image";

export const REVIEW_UPLOAD_SIGNAL_LABELS: Record<
  ReviewUploadSignalType,
  { en: string; short: string }
> = {
  duplicate_sha256: { en: "Same image used in other reviews", short: "duplicate" },
  mime_mismatch: { en: "Claimed type did not match image bytes", short: "mime" },
  polyglot_or_bomb: { en: "Trailing data or decompression bomb", short: "bomb" },
  too_fast: { en: "Submitted faster than 3s after form load", short: "too fast" },
  rate_limited: { en: "Upload rate limit hit", short: "rate" },
  ip_reject_flood: { en: "Many failed uploads from this IP", short: "ip flood" },
  consent_missing: { en: "Photo consent not checked", short: "consent" },
  invalid_image: { en: "Rejected image content", short: "invalid" },
};
