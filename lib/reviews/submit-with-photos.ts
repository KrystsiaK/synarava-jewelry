import "server-only";

import { Prisma, type ProductReviewStatus } from "@prisma/client";

import { checkRateLimit } from "@/lib/auth/rate-limit";
import { revalidateStorefrontPath } from "@/lib/content/revalidate-storefront";
import { db } from "@/lib/db";
import { normalizeReviewEmail, publicAuthorName } from "@/lib/reviews/author";
import { toProductReviewsData } from "@/lib/reviews/map-public";
import {
  REVIEW_PHOTO_FIELD,
  REVIEW_PHOTO_LIMITS,
  REVIEW_PHOTO_RATE_LIMITS,
  type ReviewUploadSignalType,
} from "@/lib/reviews/photo-config";
import {
  processReviewPhotoFile,
  type ReviewPhotoProcessOk,
} from "@/lib/reviews/photo-pipeline";
import {
  hashReviewUploadIp,
  uniqueSignals,
  verifyReviewFormTimingToken,
} from "@/lib/reviews/photo-security";
import {
  buildReviewPhotoStorageKey,
  deleteReviewPhotoObjects,
  putReviewPhotoObject,
} from "@/lib/reviews/photo-storage";
import type { ProductReviewsData } from "@/lib/reviews/public";
import { productReviewSubmitSchema } from "@/lib/reviews/schema";
import { getProductReviewsSettings } from "@/lib/reviews/settings";
import { isSynaravaProductAccessible } from "@/lib/shopify/reconciliation";

export type ReviewSubmitNotice =
  | "checkFields"
  | "productNotReady"
  | "rateLimited"
  | "publishFailed"
  | "pendingModeration"
  | "success";

export type ReviewSubmitField =
  | "rating"
  | "title"
  | "body"
  | "authorName"
  | "authorEmail"
  | "photos"
  | "photosConsent"
  | "formTiming";

export type ReviewSubmitResult = {
  notice: ReviewSubmitNotice;
  fieldErrors?: Partial<Record<ReviewSubmitField, string>>;
  average?: number | null;
  count?: number;
  reviews?: ProductReviewsData["reviews"];
};

const publishedSelect = {
  id: true,
  rating: true,
  title: true,
  body: true,
  authorName: true,
  status: true,
  verifiedPurchase: true,
  createdAt: true,
  locale: true,
  translations: { select: { locale: true, title: true, body: true } },
  photos: {
    where: { review: { status: "PUBLISHED" } },
    orderBy: { position: "asc" as const },
    select: { id: true, width: true, height: true },
  },
} as const;

/** Count ALL multipart parts for the photos field, including empty File stubs. */
export function collectReviewPhotoParts(formData: FormData): File[] {
  const parts = formData.getAll(REVIEW_PHOTO_FIELD);
  return parts.filter((part): part is File => typeof File !== "undefined" && part instanceof File);
}

async function listPublishedReviews(
  productId: string,
  visitorLocale?: string | null,
): Promise<ProductReviewsData> {
  const rows = await db.productReview.findMany({
    where: { productId, status: "PUBLISHED" },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      rating: true,
      title: true,
      body: true,
      authorName: true,
      status: true,
      verifiedPurchase: true,
      createdAt: true,
      locale: true,
      translations: { select: { locale: true, title: true, body: true } },
      photos: {
        orderBy: { position: "asc" },
        select: { id: true, width: true, height: true },
      },
    },
  });
  return toProductReviewsData(rows, visitorLocale);
}

async function recordSignals(input: {
  ipHash: string;
  reviewId?: string | null;
  signals: ReviewUploadSignalType[];
}) {
  const signals = uniqueSignals(input.signals);
  for (const signal of signals) {
    await db.reviewUploadEvent.create({
      data: {
        ipHash: input.ipHash,
        signal,
        reviewId: input.reviewId ?? null,
      },
    });
  }
}

async function noteReject(ipHash: string, signals: ReviewUploadSignalType[]) {
  await recordSignals({ ipHash, signals });
  const rejectLimit = await checkRateLimit("review-photo-rejects", ipHash, {
    max: REVIEW_PHOTO_RATE_LIMITS.ipRejectsMax,
    windowMs: REVIEW_PHOTO_RATE_LIMITS.ipRejectsWindowMs,
  });
  if (!rejectLimit.ok) {
    await checkRateLimit("review-photo-ip-block", ipHash, {
      max: REVIEW_PHOTO_RATE_LIMITS.ipBlockMax,
      windowMs: REVIEW_PHOTO_RATE_LIMITS.ipBlockWindowMs,
    });
    await recordSignals({ ipHash, signals: ["ip_reject_flood"] });
  }
}

export async function submitProductReviewWithPhotos(input: {
  fields: Record<string, string>;
  photos: File[];
  ip: string;
  contentLength: number | null;
}): Promise<ReviewSubmitResult> {
  const ipHash = hashReviewUploadIp(input.ip);

  // Content-Length before body work (caller may already have parsed FormData in tests).
  if (
    input.contentLength != null &&
    input.contentLength > REVIEW_PHOTO_LIMITS.maxRequestBodyBytes
  ) {
    await recordSignals({ ipHash, signals: ["rate_limited"] });
    return { notice: "rateLimited" };
  }

  const photoParts = input.photos;
  const hasPhotos = photoParts.some((file) => file.size > 0);

  if (photoParts.length > REVIEW_PHOTO_LIMITS.maxFiles) {
    await noteReject(ipHash, ["invalid_image"]);
    return {
      notice: "checkFields",
      fieldErrors: { photos: "tooMany" },
    };
  }

  const parsed = productReviewSubmitSchema.safeParse({
    productSlug: input.fields.productSlug,
    locale: input.fields.locale,
    rating: input.fields.rating,
    title: input.fields.title ?? "",
    body: input.fields.body ?? "",
    authorName: input.fields.authorName,
    authorEmail: input.fields.authorEmail,
    company: input.fields.company ?? "",
  });
  if (!parsed.success) {
    const fields = parsed.error.flatten().fieldErrors;
    return {
      notice: "checkFields",
      fieldErrors: {
        rating: fields.rating?.[0] ? "rating" : undefined,
        title: fields.title?.[0] ? "title" : undefined,
        body: fields.body?.[0] ? "body" : undefined,
        authorName: fields.authorName?.[0] ? "authorName" : undefined,
        authorEmail: fields.authorEmail?.[0] ? "authorEmail" : undefined,
      },
    };
  }

  if (parsed.data.company.trim()) {
    return { notice: "success", average: null, count: 0, reviews: [] };
  }

  if (hasPhotos) {
    const consent = (input.fields.photosConsent ?? "").toLowerCase();
    if (consent !== "on" && consent !== "true" && consent !== "1") {
      await recordSignals({ ipHash, signals: ["consent_missing"] });
      return {
        notice: "checkFields",
        fieldErrors: { photosConsent: "required" },
      };
    }
  }

  // Timing token on every submit through /api/reviews (text-only included).
  const timing = verifyReviewFormTimingToken(input.fields.formTiming);
  if (!timing.ok) {
    await noteReject(ipHash, timing.reason === "too_fast" ? ["too_fast"] : ["invalid_image"]);
    return {
      notice: "checkFields",
      fieldErrors: { formTiming: timing.reason },
    };
  }

  const product = await db.product.findUnique({
    where: { slug: parsed.data.productSlug },
    select: { id: true, status: true, visibility: true, slug: true },
  });
  if (!product || !isSynaravaProductAccessible(product.status, product.visibility)) {
    return { notice: "productNotReady" };
  }

  const email = normalizeReviewEmail(parsed.data.authorEmail);

  // Existing review: neutral success WITHOUT processing or uploading files.
  const existing = await db.productReview.findUnique({
    where: {
      productId_authorEmail: {
        productId: product.id,
        authorEmail: email,
      },
    },
    select: { id: true, status: true },
  });
  if (existing) {
    const reviews = await listPublishedReviews(product.id, parsed.data.locale);
    return {
      notice: "success",
      average: reviews.average,
      count: reviews.count,
      reviews: reviews.reviews,
    };
  }

  // Text-only path: reuse standard rate limits from action (caller may still use SA).
  if (!hasPhotos) {
    const ipLimit = await checkRateLimit("product-review-ip", input.ip, {
      max: 5,
      windowMs: 24 * 60 * 60 * 1000,
    });
    if (!ipLimit.ok) return { notice: "rateLimited" };
    const emailLimit = await checkRateLimit("product-review-email", email, {
      max: 5,
      windowMs: 24 * 60 * 60 * 1000,
    });
    if (!emailLimit.ok) return { notice: "rateLimited" };
  } else {
    const ipUploads = await checkRateLimit("review-photo-ip", input.ip, {
      max: REVIEW_PHOTO_RATE_LIMITS.ipUploadsMax,
      windowMs: REVIEW_PHOTO_RATE_LIMITS.ipUploadsWindowMs,
    });
    if (!ipUploads.ok) {
      await recordSignals({ ipHash, signals: ["rate_limited"] });
      return { notice: "rateLimited" };
    }
    const emailUploads = await checkRateLimit("review-photo-email", email, {
      max: REVIEW_PHOTO_RATE_LIMITS.emailUploadsMax,
      windowMs: REVIEW_PHOTO_RATE_LIMITS.emailUploadsWindowMs,
    });
    if (!emailUploads.ok) {
      await recordSignals({ ipHash, signals: ["rate_limited"] });
      return { notice: "rateLimited" };
    }
    const globalPhotos = await checkRateLimit("review-photo-global-count", "all", {
      max: REVIEW_PHOTO_RATE_LIMITS.globalPhotosMax,
      windowMs: REVIEW_PHOTO_RATE_LIMITS.globalPhotosWindowMs,
    });
    if (!globalPhotos.ok) {
      await recordSignals({ ipHash, signals: ["rate_limited"] });
      return { notice: "rateLimited" };
    }
  }

  const settings = await getProductReviewsSettings();
  const nonEmptyPhotos = photoParts.filter((file) => file.size > 0);

  let totalBytes = 0;
  for (const file of nonEmptyPhotos) {
    totalBytes += file.size;
  }
  if (totalBytes > REVIEW_PHOTO_LIMITS.maxBytesTotal) {
    await noteReject(ipHash, ["invalid_image"]);
    return { notice: "checkFields", fieldErrors: { photos: "tooLargeTotal" } };
  }

  const processed: ReviewPhotoProcessOk[] = [];
  const allSignals: ReviewUploadSignalType[] = [];
  for (const file of nonEmptyPhotos) {
    const result = await processReviewPhotoFile(file);
    allSignals.push(...result.signals);
    if (!result.ok) {
      await noteReject(ipHash, result.signals);
      const code =
        result.code === "too_large"
          ? "tooLarge"
          : result.code === "mime_mismatch" || result.code === "unsupported"
            ? "badFormat"
            : "invalid";
      return { notice: "checkFields", fieldErrors: { photos: code } };
    }
    processed.push(result);
  }

  // Photos always force PENDING — even when moderationBeforePublish is false.
  const status: ProductReviewStatus =
    processed.length > 0 ? "PENDING" : settings.moderationBeforePublish ? "PENDING" : "PUBLISHED";

  // Approx daily storage budget: one rate-limit token per ~100 KiB encoded (before S3).
  if (processed.length > 0) {
    const encodedTotal = processed.reduce((sum, photo) => sum + photo.bytes, 0);
    const tokens = Math.max(1, Math.ceil(encodedTotal / (100 * 1024)));
    for (let i = 0; i < tokens; i += 1) {
      const storageLimit = await checkRateLimit("review-photo-storage-bytes", "all", {
        max: Math.max(
          1,
          Math.ceil(REVIEW_PHOTO_RATE_LIMITS.globalStorageBytesMax / (100 * 1024)),
        ),
        windowMs: REVIEW_PHOTO_RATE_LIMITS.globalStorageWindowMs,
      });
      if (!storageLimit.ok) {
        await recordSignals({ ipHash, signals: ["rate_limited"] });
        return { notice: "rateLimited" };
      }
    }
  }

  const uploadedKeys: string[] = [];
  // Pre-generate review id so storage keys can include it before the DB write.
  const reviewId = `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

  try {
    for (let i = 0; i < processed.length; i += 1) {
      const photo = processed[i]!;
      const storageKey = buildReviewPhotoStorageKey(reviewId);
      await putReviewPhotoObject({ storageKey, body: photo.buffer });
      uploadedKeys.push(storageKey);

      const duplicate = await db.productReviewPhoto.findFirst({
        where: { sha256: photo.sha256 },
        select: { id: true },
      });
      if (duplicate) allSignals.push("duplicate_sha256");
    }

    await db.$transaction(async (tx) => {
      await tx.productReview.create({
        data: {
          id: reviewId,
          productId: product.id,
          locale: parsed.data.locale,
          rating: parsed.data.rating,
          title: parsed.data.title,
          body: parsed.data.body,
          authorName: publicAuthorName(parsed.data.authorName),
          authorEmail: email,
          status,
          verifiedPurchase: false,
          moderatedAt: status === "PUBLISHED" ? new Date() : null,
          moderatedBy: status === "PUBLISHED" ? "storefront-submit" : null,
          photos: {
            create: processed.map((photo, position) => ({
              position,
              storageKey: uploadedKeys[position]!,
              width: photo.width,
              height: photo.height,
              bytes: photo.bytes,
              sha256: photo.sha256,
            })),
          },
        },
      });
    });
  } catch (error) {
    try {
      await deleteReviewPhotoObjects(uploadedKeys);
    } catch (cleanupError) {
      console.error(
        "[product-reviews] S3 compensation failed:",
        cleanupError instanceof Error ? cleanupError.message : "unknown",
      );
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const reviews = await listPublishedReviews(product.id, parsed.data.locale);
      return {
        notice: "success",
        average: reviews.average,
        count: reviews.count,
        reviews: reviews.reviews,
      };
    }
    console.error(
      "[product-reviews] photo submit failed:",
      error instanceof Error ? error.message : "unknown",
    );
    return { notice: "publishFailed" };
  }

  await recordSignals({
    ipHash,
    reviewId,
    signals: allSignals,
  });

  const reviews = await listPublishedReviews(product.id, parsed.data.locale);
  if (status === "PUBLISHED") {
    revalidateStorefrontPath(`/products/${parsed.data.productSlug}`);
  }

  return {
    notice: status === "PENDING" ? "pendingModeration" : "success",
    average: reviews.average,
    count: reviews.count,
    reviews: reviews.reviews,
  };
}

// Keep select shape referenced so future map-public photo wiring stays typed.
void publishedSelect;
