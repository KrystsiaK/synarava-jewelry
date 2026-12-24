"use server";

import { revalidatePath } from "next/cache";

import { requireAdminSession } from "@/lib/auth/admin-session";
import { revalidateStorefrontPath } from "@/lib/content/revalidate-storefront";
import { db } from "@/lib/db";
import { generateReviewTranslation } from "@/lib/reviews/ai-generate";
import {
  changeProductReviewLocale,
  ReviewPublishTranslationsError,
  setProductReviewStatus,
  updateProductReviewOriginal,
  upsertProductReviewTranslation,
} from "@/lib/reviews/mutations";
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
  success?: string;
  /** The review's language and translations as stored now, also after a failed translation. */
  copy?: { locale: string; translations: ReviewTranslationCopy[] };
};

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

export async function saveProductReviewOriginalAction(
  formData: FormData,
): Promise<AdminReviewsActionState> {
  await requireAdminSession("/admin/reviews");
  const id = String(formData.get("id") ?? "").trim();
  const title = String(formData.get("title") ?? "");
  const body = String(formData.get("body") ?? "");
  if (!id) return { error: "Review id is required." };

  await updateProductReviewOriginal({ id, title, body });
  await revalidateReviewedProducts([id]);
  revalidatePath("/admin/reviews");
  return {
    success: "Original review saved. Translations were cleared — regenerate them before publish.",
  };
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

export async function saveProductReviewTranslationAction(
  formData: FormData,
): Promise<AdminReviewsActionState> {
  await requireAdminSession("/admin/reviews");
  const reviewId = String(formData.get("reviewId") ?? "").trim();
  const locale = String(formData.get("locale") ?? "").trim().toLowerCase();
  const title = String(formData.get("title") ?? "");
  const body = String(formData.get("body") ?? "");
  if (!reviewId) return { error: "Review id is required." };
  const siteLocales = await getReviewSiteLocales();
  if (!siteLocales.includes(locale)) {
    return { error: "Choose a supported locale." };
  }

  try {
    await upsertProductReviewTranslation({ reviewId, locale, title, body });
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Could not save translation.",
    };
  }

  await revalidateReviewedProducts([reviewId]);
  revalidatePath("/admin/reviews");
  return { success: `${reviewLanguageLabel(locale)} text saved.` };
}

/**
 * One click: translate the buyer's words into a site language and save them.
 * If the review is filed under the wrong language, that is corrected first,
 * otherwise the slot being translated could be the original itself.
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
    select: {
      locale: true,
      localeConfirmed: true,
      body: true,
      translations: { select: { locale: true, title: true, body: true } },
    },
  });
  if (!review) return { error: "Review not found." };

  const target = String(targetLocale).trim().toLowerCase();
  const locale = reviewLanguage(review);
  let translations: ReviewTranslationCopy[] = review.translations;
  if (locale !== review.locale.toLowerCase()) {
    translations = await changeProductReviewLocale({ id: reviewId, locale });
  }

  const result = await generateReviewTranslation({
    reviewId,
    targetLocale: target,
    actor: { username: session.username, sessionId: session.sessionId },
  });
  if (result.ok) {
    const { title, body } = result;
    await upsertProductReviewTranslation({ reviewId, locale: target, title, body });
    translations = [
      ...translations.filter((row) => row.locale.toLowerCase() !== target),
      { locale: target, title, body },
    ];
  }
  await revalidateReviewedProducts([reviewId]);
  revalidatePath("/admin/reviews");

  const copy = { locale, translations };
  return result.ok
    ? { success: `Translated to ${reviewLanguageLabel(target)} and saved.`, copy }
    : { error: result.message, copy };
}
