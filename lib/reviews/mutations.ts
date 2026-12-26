import "server-only";

import { Prisma, type ProductReviewStatus } from "@prisma/client";

import { db } from "@/lib/db";
import { normalizeReviewEmail, publicAuthorName } from "@/lib/reviews/author";
import { detectReviewLanguage } from "@/lib/reviews/detect-language";
import { getProductReviewsSettings } from "@/lib/reviews/settings";
import { toProductReviewsData } from "@/lib/reviews/map-public";
import type { ProductReviewsData } from "@/lib/reviews/public";
import { getRequiredReviewTranslationLocales } from "@/lib/reviews/required-translation-locales";
import {
  formatMissingReviewTranslationsError,
  missingReviewTranslationLocales,
  type ReviewTranslationCopy,
} from "@/lib/reviews/translations";

export type ReviewPhotoCreateInput = {
  position: number;
  storageKey: string;
  width: number;
  height: number;
  bytes: number;
  sha256: string;
};

export type UpsertLocalReviewInput = {
  productId: string;
  locale: string;
  rating: number;
  title: string;
  body: string;
  authorName: string;
  authorEmail: string;
  /** Pre-allocated id (photo path needs it for S3 keys before the DB write). */
  reviewId?: string;
  /** Ready photo rows (already uploaded). Any photos force PENDING. */
  photos?: ReviewPhotoCreateInput[];
};

export type UpsertLocalReviewOutcome = {
  reviews: ProductReviewsData;
  /**
   * Existing row for (productId, authorEmail) left untouched — email is not
   * verified on anonymous submit, so create-only. Caller returns neutral success.
   */
  blockedHidden: boolean;
  /** True when the write made a PUBLISHED review visible on the storefront. */
  storefrontChanged: boolean;
  /** Created review id when a new row was written. */
  reviewId?: string;
  status?: ProductReviewStatus;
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
  localeConfirmed: true,
  translations: { select: { locale: true, title: true, body: true } },
  photos: {
    orderBy: { position: "asc" as const },
    select: { id: true, width: true, height: true },
  },
} as const;

export async function listPublishedReviews(
  productId: string,
  visitorLocale?: string | null,
): Promise<ProductReviewsData> {
  const rows = await db.productReview.findMany({
    where: { productId, status: "PUBLISHED" },
    orderBy: { createdAt: "desc" },
    select: publishedSelect,
  });
  return toProductReviewsData(rows, visitorLocale);
}

/**
 * Create-only by (productId, authorEmail).
 * - Photos present → always PENDING.
 * - Else moderation on (default): create → PENDING.
 * - Else moderation off: create → PUBLISHED (moderatedBy "auto").
 * - Any existing row (any status) is left untouched — anonymous email is unverified.
 */
export async function upsertLocalProductReview(
  input: UpsertLocalReviewInput,
): Promise<UpsertLocalReviewOutcome> {
  const settings = await getProductReviewsSettings();
  const authorEmail = normalizeReviewEmail(input.authorEmail);
  const authorName = publicAuthorName(input.authorName);
  const photos = input.photos ?? [];

  const existing = await db.productReview.findUnique({
    where: {
      productId_authorEmail: {
        productId: input.productId,
        authorEmail,
      },
    },
    select: { status: true },
  });

  // Any prior row: write nothing. Same neutral path for HIDDEN / PENDING / PUBLISHED.
  if (existing) {
    return {
      reviews: await listPublishedReviews(input.productId, input.locale),
      blockedHidden: true,
      storefrontChanged: false,
    };
  }

  const status: ProductReviewStatus =
    photos.length > 0
      ? "PENDING"
      : settings.moderationBeforePublish
        ? "PENDING"
        : "PUBLISHED";
  const now = new Date();

  try {
    await db.productReview.create({
      data: {
        ...(input.reviewId ? { id: input.reviewId } : {}),
        productId: input.productId,
        // The form sends the site language; buyers often write in another one.
        locale: detectReviewLanguage(input.body) ?? input.locale,
        rating: input.rating,
        title: input.title,
        body: input.body,
        authorName,
        authorEmail,
        status,
        verifiedPurchase: false,
        moderatedAt: status === "PUBLISHED" ? now : null,
        moderatedBy: status === "PUBLISHED" ? "auto" : null,
        ...(photos.length > 0
          ? {
              photos: {
                create: photos.map((photo) => ({
                  position: photo.position,
                  storageKey: photo.storageKey,
                  width: photo.width,
                  height: photo.height,
                  bytes: photo.bytes,
                  sha256: photo.sha256,
                })),
              },
            }
          : {}),
      },
    });
  } catch (error) {
    // Concurrent create on the same (productId, authorEmail) — treat as existing.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return {
        reviews: await listPublishedReviews(input.productId, input.locale),
        blockedHidden: true,
        storefrontChanged: false,
      };
    }
    throw error;
  }

  return {
    reviews: await listPublishedReviews(input.productId, input.locale),
    blockedHidden: false,
    storefrontChanged: status === "PUBLISHED",
    reviewId: input.reviewId,
    status,
  };
}

export class ReviewPublishTranslationsError extends Error {
  readonly missingLocales: string[];

  constructor(missingLocales: string[]) {
    super(formatMissingReviewTranslationsError(missingLocales));
    this.name = "ReviewPublishTranslationsError";
    this.missingLocales = missingLocales;
  }
}

export async function setProductReviewStatus(input: {
  ids: string[];
  status: ProductReviewStatus;
  moderatedBy: string;
}): Promise<number> {
  if (input.ids.length === 0) return 0;

  if (input.status === "PUBLISHED") {
    const rows = await db.productReview.findMany({
      where: { id: { in: input.ids } },
      select: {
        id: true,
        locale: true,
        title: true,
        body: true,
        translations: { select: { locale: true, title: true, body: true } },
      },
    });
    const requiredLocales = await getRequiredReviewTranslationLocales();
    const missing = new Set<string>();
    for (const row of rows) {
      for (const code of missingReviewTranslationLocales(
        { locale: row.locale, title: row.title, body: row.body },
        row.translations,
        requiredLocales,
      )) {
        missing.add(code);
      }
    }
    if (missing.size > 0) {
      throw new ReviewPublishTranslationsError([...missing].sort());
    }
  }

  const result = await db.productReview.updateMany({
    where: { id: { in: input.ids } },
    data: {
      status: input.status,
      moderatedAt: new Date(),
      moderatedBy: input.moderatedBy,
    },
  });
  return result.count;
}

/** Admin edits the submitted original. Translations stay: visitors keep reading them. */
export async function updateProductReviewOriginal(input: {
  id: string;
  title: string;
  body: string;
}): Promise<void> {
  await db.productReview.update({
    where: { id: input.id },
    data: { title: input.title, body: input.body },
  });
}

/**
 * Correct the language of the submitted original (the form records the site
 * language, not the one the buyer wrote in). The text stays the original. Copy
 * already stored under the new language moves to the old one only when it is
 * written in the old one (two swapped texts). Any other copy stays where it is,
 * unused, so choosing a wrong language and going back loses nothing. A plain
 * duplicate of the original is dropped.
 */
export async function changeProductReviewLocale(input: {
  id: string;
  locale: string;
  /** An admin chose it by hand, so detection must respect it from now on. */
  confirmed?: boolean;
}): Promise<ReviewTranslationCopy[]> {
  const locale = input.locale.trim().toLowerCase();
  return db.$transaction(async (tx) => {
    const review = await tx.productReview.findUnique({
      where: { id: input.id },
      select: { locale: true, body: true, translations: { where: { locale } } },
    });
    if (!review) throw new Error("Review not found.");

    const [displaced] = review.translations;
    if (displaced?.body.trim() === review.body.trim()) {
      await tx.productReviewTranslation.delete({ where: { id: displaced.id } });
    } else if (displaced && detectReviewLanguage(displaced.body) === review.locale.toLowerCase()) {
      await tx.productReviewTranslation.update({
        where: { id: displaced.id },
        data: { locale: review.locale.toLowerCase() },
      });
    }
    const updated = await tx.productReview.update({
      where: { id: input.id },
      data: { locale, ...(input.confirmed ? { localeConfirmed: true } : {}) },
      select: { translations: { select: { locale: true, title: true, body: true } } },
    });
    return updated.translations;
  });
}

/** Upsert one non-original locale translation (admin-prepared). */
export async function upsertProductReviewTranslation(input: {
  reviewId: string;
  locale: string;
  title: string;
  body: string;
}): Promise<void> {
  const locale = input.locale.trim().toLowerCase();
  const review = await db.productReview.findUnique({
    where: { id: input.reviewId },
    select: { locale: true },
  });
  if (!review) throw new Error("Review not found.");
  if (review.locale.toLowerCase() === locale) {
    throw new Error("Original locale does not use a translation row.");
  }

  await db.productReviewTranslation.upsert({
    where: {
      reviewId_locale: { reviewId: input.reviewId, locale },
    },
    create: {
      reviewId: input.reviewId,
      locale,
      title: input.title,
      body: input.body,
    },
    update: {
      title: input.title,
      body: input.body,
    },
  });
}
