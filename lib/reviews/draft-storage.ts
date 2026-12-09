import { z } from "zod";

export const REVIEW_DRAFT_STORAGE_KEY = "synarava:review-drafts:v1" as const;

const MAX_DRAFTS = 20;
const MAX_THUMB_CHARS = 20_000; // ~15KB binary ≈ larger as data-URL
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

const draftThumbSchema = z
  .string()
  .max(MAX_THUMB_CHARS)
  .refine((value) => value.startsWith("data:image/"), "thumb must be a data URL");

export const reviewDraftSchema = z.object({
  reviewId: z.string().trim().min(8).max(64),
  productSlug: z.string().trim().min(1).max(200),
  rating: z.number().int().min(1).max(5),
  title: z.string().max(120).default(""),
  body: z.string().max(2_000).default(""),
  authorName: z.string().trim().min(1).max(80),
  createdAt: z.string().datetime({ offset: true }).or(z.string().datetime()),
  thumbs: z.array(draftThumbSchema).max(3).default([]),
});

export type ReviewDraftRecord = z.infer<typeof reviewDraftSchema>;

const draftListSchema = z.array(reviewDraftSchema).max(MAX_DRAFTS);

function readRaw(storage: Storage): unknown {
  const raw = storage.getItem(REVIEW_DRAFT_STORAGE_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    storage.removeItem(REVIEW_DRAFT_STORAGE_KEY);
    return [];
  }
}

/** Validate + prune local drafts. Clears key on corrupt / hostile payload. */
export function loadReviewDrafts(storage: Storage = localStorage): ReviewDraftRecord[] {
  const parsed = draftListSchema.safeParse(readRaw(storage));
  if (!parsed.success) {
    storage.removeItem(REVIEW_DRAFT_STORAGE_KEY);
    return [];
  }
  const now = Date.now();
  return parsed.data.filter((draft) => {
    const created = Date.parse(draft.createdAt);
    return Number.isFinite(created) && now - created < THIRTY_DAYS_MS;
  });
}

export function saveReviewDraft(
  draft: ReviewDraftRecord,
  storage: Storage = localStorage,
): void {
  const validated = reviewDraftSchema.safeParse(draft);
  if (!validated.success) return;

  const existing = loadReviewDrafts(storage).filter(
    (item) => item.reviewId !== validated.data.reviewId,
  );
  const next = [validated.data, ...existing].slice(0, MAX_DRAFTS);

  try {
    storage.setItem(REVIEW_DRAFT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Quota exceeded — retry without thumbs.
    const withoutThumbs = next.map((item) =>
      item.reviewId === validated.data.reviewId ? { ...item, thumbs: [] } : item,
    );
    try {
      storage.setItem(REVIEW_DRAFT_STORAGE_KEY, JSON.stringify(withoutThumbs));
    } catch {
      // Silent: draft UI still works from in-memory state for this session.
    }
  }
}

export function removeReviewDraft(
  reviewId: string,
  storage: Storage = localStorage,
): void {
  const next = loadReviewDrafts(storage).filter((item) => item.reviewId !== reviewId);
  if (next.length === 0) {
    storage.removeItem(REVIEW_DRAFT_STORAGE_KEY);
    return;
  }
  storage.setItem(REVIEW_DRAFT_STORAGE_KEY, JSON.stringify(next));
}

export function draftsForProduct(
  productSlug: string,
  publishedIds: ReadonlySet<string>,
  storage: Storage = localStorage,
): ReviewDraftRecord[] {
  return loadReviewDrafts(storage).filter(
    (draft) => draft.productSlug === productSlug && !publishedIds.has(draft.reviewId),
  );
}

/** Browser-only: shrink a File to a JPEG data-URL thumb (≤160px, q0.7). */
export async function fileToDraftThumb(file: File): Promise<string | null> {
  if (typeof createImageBitmap !== "function") return null;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 160 / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return null;
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const dataUrl = canvas.toDataURL("image/jpeg", 0.7);
    if (dataUrl.length > MAX_THUMB_CHARS) return null;
    return dataUrl;
  } catch {
    return null;
  }
}
