"use client";

import { useSyncExternalStore } from "react";

import {
  saveProductReviewCopyAction,
  type AdminReviewCopySaveState,
} from "@/app/admin/actions/reviews";
import { createDraftStore } from "@/lib/admin/draft-store";
import type { AdminReviewListItem } from "@/lib/reviews/queries";
import { reviewLanguage, reviewLanguageLabel } from "@/lib/reviews/translations";

export type DraftCopy = { title: string; body: string };

export const REVIEWS_DRAFT_STORAGE_KEY = "adm-draft:reviews";

const store = createDraftStore(REVIEWS_DRAFT_STORAGE_KEY);

export type DraftFieldName = "title" | "body";

export function savedCopy(
  item: { title: string; body: string; translations: AdminReviewListItem["translations"] },
  locale: string,
): DraftCopy {
  if (locale === "original") return { title: item.title, body: item.body };
  const row = item.translations.find((entry) => entry.locale.toLowerCase() === locale);
  return row ? { title: row.title, body: row.body } : { title: "", body: "" };
}

function encodeCopy(copy: DraftCopy): string {
  return JSON.stringify({ title: copy.title, body: copy.body });
}

function decodeCopy(raw: string): DraftCopy | null {
  try {
    const parsed = JSON.parse(raw) as { title?: unknown; body?: unknown };
    if (typeof parsed.title !== "string" || typeof parsed.body !== "string") return null;
    return { title: parsed.title, body: parsed.body };
  } catch {
    return null;
  }
}

function localeField(reviewId: string, locale: string) {
  return store.getSnapshot()[reviewId]?.[locale];
}

export const reviewsDraftStore = {
  subscribe: store.subscribe,
  getSnapshot: store.getSnapshot,
  getServerSnapshot: store.getServerSnapshot,
  resetForTests: store.resetForTests,
  hasDrafts() {
    return Object.keys(store.getSnapshot()).length > 0;
  },
  reviewIds() {
    return Object.keys(store.getSnapshot());
  },
  dirtyLocales(reviewId: string) {
    return Object.keys(store.getSnapshot()[reviewId] ?? {});
  },
  getCopy(reviewId: string, locale: string): DraftCopy | null {
    const field = localeField(reviewId, locale);
    return field ? decodeCopy(field.value) : null;
  },
  getBase(reviewId: string, locale: string): DraftCopy | null {
    const field = localeField(reviewId, locale);
    return field ? decodeCopy(field.base) : null;
  },
  readCopy(reviewId: string, locale: string, saved: DraftCopy): DraftCopy {
    return this.getCopy(reviewId, locale) ?? saved;
  },
  set(reviewId: string, locale: string, field: DraftFieldName, value: string, saved: DraftCopy) {
    const current = this.readCopy(reviewId, locale, saved);
    const base = this.getBase(reviewId, locale) ?? saved;
    const next = { ...current, [field]: value };
    store.set(reviewId, locale, encodeCopy(next), encodeCopy(base));
  },
  discardReview(reviewId: string) {
    store.reset(reviewId);
  },
  discardAll() {
    store.reset();
  },
  markSaved(reviewId: string, locale: string, sent: DraftCopy) {
    store.markSaved(reviewId, { [locale]: encodeCopy(sent) });
  },
  rebase(reviewId: string, locale: string, saved: DraftCopy) {
    const draft = this.readCopy(reviewId, locale, saved);
    const current = { ...(store.getSnapshot()[reviewId] ?? {}) };
    store.reset(reviewId);
    for (const [key, field] of Object.entries(current)) {
      if (key === locale) continue;
      store.set(reviewId, key, field.value, field.base);
    }
    store.set(reviewId, locale, encodeCopy(draft), encodeCopy(saved));
  },
};

export function rebaseReviewDrafts(
  reviewId: string,
  copy: { title: string; body: string; translations: AdminReviewListItem["translations"] },
) {
  for (const locale of reviewsDraftStore.dirtyLocales(reviewId)) {
    reviewsDraftStore.rebase(reviewId, locale, savedCopy(copy, locale));
  }
}

export async function saveReviewDraft(
  reviewId: string,
  item?: AdminReviewListItem | null,
): Promise<AdminReviewCopySaveState & { skipped?: boolean }> {
  const locales = reviewsDraftStore.dirtyLocales(reviewId);
  const copies = locales.flatMap((locale) => {
    const saved = item ? savedCopy(item, locale) : reviewsDraftStore.getBase(reviewId, locale);
    if (!saved) return [];
    const value = reviewsDraftStore.readCopy(reviewId, locale, saved);
    const base = reviewsDraftStore.getBase(reviewId, locale) ?? saved;
    return [
      {
        locale,
        title: value.title,
        body: value.body,
        baseTitle: base.title,
        baseBody: base.body,
      },
    ];
  });
  if (copies.length === 0) return { skipped: true };
  const empty = copies.find((copy) => !copy.body.trim());
  if (empty) {
    const languageCode =
      empty.locale !== "original" ? empty.locale : item ? reviewLanguage(item) : null;
    return {
      error: languageCode
        ? `Add text in ${reviewLanguageLabel(languageCode)} before saving.`
        : "Add text before saving.",
    };
  }
  const result = await saveProductReviewCopyAction({ reviewId, copies });
  if (result.error) {
    if (result.copy) rebaseReviewDrafts(reviewId, result.copy);
    return result;
  }
  for (const copy of copies) {
    reviewsDraftStore.markSaved(reviewId, copy.locale, { title: copy.title, body: copy.body });
  }
  return result;
}

export function useReviewsDrafts() {
  return useSyncExternalStore(
    reviewsDraftStore.subscribe,
    reviewsDraftStore.getSnapshot,
    reviewsDraftStore.getServerSnapshot,
  );
}
