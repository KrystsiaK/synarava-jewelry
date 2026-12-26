"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireAdminSession } from "@/lib/auth/admin-session";
import { revalidateStorefrontPath } from "@/lib/content/revalidate-storefront";
import { db } from "@/lib/db";
import { generateReviewTranslation } from "@/lib/reviews/ai-generate";
import {
  changeProductReviewLocale,
  changeProductReviewLocaleInTx,
  ReviewPublishTranslationsError,
  setProductReviewStatus,
} from "@/lib/reviews/mutations";
import { sameText } from "@/lib/admin/draft-store";
import { deleteReviewPhotoObject } from "@/lib/reviews/photo-storage";
import { productReviewStatusSchema } from "@/lib/reviews/schema";
import {
  setProductReviewsSettings,
  type ProductReviewsSettings,
} from "@/lib/reviews/settings";
import { PRODUCT_REVIEWS_SETTINGS_FIELD_DEFS } from "@/lib/reviews/settings-fields";
import { getReviewSiteLocales } from "@/lib/reviews/site-locales";
import {
  reviewLanguage,
  reviewLanguageLabel,
  reviewOriginalLanguages,
  type ReviewTranslationCopy,
} from "@/lib/reviews/translations";

export type AdminReviewsActionState = {
  error?: string;
  success?: string;
  updated?: number;
};

export type AdminReviewTranslationActionState = {
  error?: string;
  title?: string;
  body?: string;
};

export type AdminReviewCopyDraft = {
  locale: string;
  title: string;
  body: string;
  baseTitle: string;
  baseBody: string;
};

export type AdminReviewCopySaveState = {
  error?: string;
  success?: string;
  copy?: {
    locale: string;
    localeConfirmed: boolean;
    title: string;
    body: string;
    translations: ReviewTranslationCopy[];
  };
};

const COPY_CONFLICT = "This text was changed elsewhere. Check it and save again.";

const reviewCopySelect = {
  locale: true,
  localeConfirmed: true,
  title: true,
  body: true,
  translations: { select: { locale: true, title: true, body: true } },
} as const;

const saveCopySchema = z.object({
  reviewId: z.string().trim().min(1),
  copies: z
    .array(
      z.object({
        locale: z.string(),
        title: z.string(),
        body: z.string(),
        baseTitle: z.string(),
        baseBody: z.string(),
      }),
    )
    .min(1),
});

async function readReviewCopy(
  id: string,
  client: { productReview: { findUnique: typeof db.productReview.findUnique } } = db,
) {
  return client.productReview.findUnique({
    where: { id },
    select: reviewCopySelect,
  });
}

function currentCopyFor(
  review: {
    title: string;
    body: string;
    translations: ReviewTranslationCopy[];
  },
  locale: string,
): { title: string; body: string } {
  if (locale === "original") return { title: review.title, body: review.body };
  const row = review.translations.find((item) => item.locale.toLowerCase() === locale);
  return row ? { title: row.title, body: row.body } : { title: "", body: "" };
}

function parseIds(formData: FormData): string[] {
  const raw = formData.getAll("ids");
  return raw
    .flatMap((value) => (typeof value === "string" ? value.split(",") : []))
    .map((value) => value.trim())
    .filter(Boolean);
}

async function revalidateReviewedProducts(ids: string[]) {
  if (ids.length === 0) return;
  const rows = await db.productReview.findMany({
    where: { id: { in: ids } },
    select: { product: { select: { slug: true } } },
  });
  for (const row of rows) {
    revalidateStorefrontPath(`/products/${row.product.slug}`);
  }
}

export async function moderateProductReviewsAction(
  formData: FormData,
): Promise<AdminReviewsActionState> {
  const session = await requireAdminSession("/admin/reviews");
  const statusParsed = productReviewStatusSchema.safeParse(formData.get("status"));
  if (!statusParsed.success) {
    return { error: "Choose a valid review status." };
  }
  const ids = parseIds(formData);
  if (ids.length === 0) {
    return { error: "Select at least one review." };
  }

  if (statusParsed.data === "PUBLISHED") {
    const confirmSuspect = formData.get("confirmSuspect") === "true";
    const flagged = await db.reviewUploadEvent.findMany({
      where: { reviewId: { in: ids } },
      select: { reviewId: true },
      distinct: ["reviewId"],
    });
    if (flagged.length > 0 && !confirmSuspect) {
      return {
        error:
          "One or more reviews have upload risk signals. Confirm publish after a manual check.",
      };
    }
  }

  try {
    const updated = await setProductReviewStatus({
      ids,
      status: statusParsed.data,
      moderatedBy: session.username,
    });
    await revalidateReviewedProducts(ids);
    revalidatePath("/admin/reviews");
    revalidatePath("/admin");

    return {
      success: `Updated ${updated} review${updated === 1 ? "" : "s"} to ${statusParsed.data}.`,
      updated,
    };
  } catch (error) {
    if (error instanceof ReviewPublishTranslationsError) {
      return { error: error.message };
    }
    throw error;
  }
}

export async function deleteProductReviewPhotoAction(
  formData: FormData,
): Promise<AdminReviewsActionState> {
  await requireAdminSession("/admin/reviews");
  const photoId = String(formData.get("photoId") ?? "").trim();
  if (!photoId) return { error: "Photo id is required." };

  const photo = await db.productReviewPhoto.findUnique({
    where: { id: photoId },
    select: { id: true, storageKey: true, reviewId: true },
  });
  if (!photo) return { error: "Photo not found." };

  await db.productReviewPhoto.delete({ where: { id: photo.id } });
  try {
    await deleteReviewPhotoObject(photo.storageKey);
  } catch {
    return {
      error: "Photo row deleted, but the storage object could not be removed. Contact support.",
    };
  }
  await revalidateReviewedProducts([photo.reviewId]);
  revalidatePath("/admin/reviews");
  return { success: "Photo deleted." };
}

/** Hard-delete a review and its S3 photo objects (DB cascade cleans rows). */
export async function deleteProductReviewAction(
  formData: FormData,
): Promise<AdminReviewsActionState> {
  await requireAdminSession("/admin/reviews");
  const id = String(formData.get("id") ?? "").trim();
  if (!id) return { error: "Review id is required." };

  const photos = await db.productReviewPhoto.findMany({
    where: { reviewId: id },
    select: { storageKey: true },
  });
  await db.productReview.delete({ where: { id } });
  try {
    await Promise.all(photos.map((photo) => deleteReviewPhotoObject(photo.storageKey)));
  } catch {
    return {
      error: "Review deleted, but one or more photo files could not be removed from storage.",
    };
  }
  revalidatePath("/admin/reviews");
  revalidatePath("/admin");
  return { success: "Review deleted." };
}

export async function saveProductReviewsSettingsAction(
  formData: FormData,
): Promise<AdminReviewsActionState> {
  await requireAdminSession("/admin/reviews");

  const updates: Partial<ProductReviewsSettings> = {};
  for (const field of PRODUCT_REVIEWS_SETTINGS_FIELD_DEFS) {
    updates[field.key] = formData.get(field.key) === "true";
  }

  await setProductReviewsSettings(updates);
  revalidatePath("/admin/reviews");
  return { success: "Review settings saved." };
}

export async function saveProductReviewCopyAction(input: {
  reviewId: string;
  copies: AdminReviewCopyDraft[];
}): Promise<AdminReviewCopySaveState> {
  await requireAdminSession("/admin/reviews");
  const parsed = saveCopySchema.safeParse(input);
  if (!parsed.success) return { error: "Could not save the review." };

  const reviewId = parsed.data.reviewId;
  const copies = parsed.data.copies;
  const siteLocales = await getReviewSiteLocales();
  for (const copy of copies) {
    const locale = copy.locale.trim().toLowerCase();
    if (locale !== "original" && !siteLocales.includes(locale)) {
      return { error: "Choose a supported locale." };
    }
    if (!copy.body.trim()) {
      return { error: "Text is required." };
    }
  }

  try {
    const outcome = await db.$transaction(async (tx) => {
      const review = await readReviewCopy(reviewId, tx);
      if (!review) return { error: "Review not found." } satisfies AdminReviewCopySaveState;

      for (const copy of copies) {
        const locale = copy.locale.trim().toLowerCase();
        const current = currentCopyFor(review, locale);
        if (!sameText(current.title, copy.baseTitle) || !sameText(current.body, copy.baseBody)) {
          return {
            error: COPY_CONFLICT,
            copy: {
              locale: review.locale,
              localeConfirmed: review.localeConfirmed,
              title: review.title,
              body: review.body,
              translations: review.translations,
            },
          } satisfies AdminReviewCopySaveState;
        }
      }

      const language = reviewLanguage(review);
      if (language !== review.locale.toLowerCase()) {
        await changeProductReviewLocaleInTx(tx, { id: reviewId, locale: language });
      }
      for (const copy of copies) {
        const locale = copy.locale.trim().toLowerCase();
        if (locale === "original") {
          await tx.productReview.update({
            where: { id: reviewId },
            data: { title: copy.title, body: copy.body },
          });
          continue;
        }
        await tx.productReviewTranslation.upsert({
          where: { reviewId_locale: { reviewId, locale } },
          create: { reviewId, locale, title: copy.title, body: copy.body },
          update: { title: copy.title, body: copy.body },
        });
      }

      const saved = await readReviewCopy(reviewId, tx);
      return {
        success: "Saved.",
        copy: saved
          ? {
              locale: saved.locale,
              localeConfirmed: saved.localeConfirmed,
              title: saved.title,
              body: saved.body,
              translations: saved.translations,
            }
          : undefined,
      } satisfies AdminReviewCopySaveState;
    });

    if (outcome.error) return outcome;

    await revalidateReviewedProducts([reviewId]);
    revalidatePath("/admin/reviews");
    return outcome;
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Could not save the review.",
    };
  }
}

export async function changeProductReviewLocaleAction(
  id: string,
  locale: string,
): Promise<AdminReviewsActionState & { translations?: ReviewTranslationCopy[] }> {
  await requireAdminSession("/admin/reviews");
  if (!id || typeof id !== "string") return { error: "Review id is required." };
  if (!reviewOriginalLanguages(await getReviewSiteLocales()).includes(locale)) {
    return { error: "Choose a supported language." };
  }

  let translations: ReviewTranslationCopy[];
  try {
    translations = await changeProductReviewLocale({ id, locale, confirmed: true });
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Could not change the language.",
    };
  }
  await revalidateReviewedProducts([id]);
  revalidatePath("/admin/reviews");
  return {
    success: `Original language is now ${reviewLanguageLabel(locale)}. Check the translations.`,
    translations,
  };
}

/**
 * Generate a translation for the admin to check. Nothing is written here:
 * Save is the only path that stores review copy.
 */
export async function translateProductReviewAction(
  reviewId: string,
  targetLocale: string,
): Promise<AdminReviewTranslationActionState> {
  let session: { username: string; sessionId: string };
  try {
    session = await requireAdminSession("/admin/reviews");
  } catch {
    return { error: "Admin session required" };
  }

  if (!reviewId || typeof reviewId !== "string") {
    return { error: "Review not found." };
  }
  const review = await db.productReview.findUnique({
    where: { id: reviewId },
    select: { id: true },
  });
  if (!review) return { error: "Review not found." };

  const result = await generateReviewTranslation({
    reviewId,
    targetLocale: String(targetLocale).trim().toLowerCase(),
    actor: { username: session.username, sessionId: session.sessionId },
  });
  return result.ok ? { title: result.title, body: result.body } : { error: result.message };
}
