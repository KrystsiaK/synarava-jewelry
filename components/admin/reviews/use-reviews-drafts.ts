"use client";

import { useSyncExternalStore } from "react";

import { saveProductReviewCopyAction } from "@/app/admin/actions/reviews";
import { createDraftStore, sameText, type DraftSnapshot } from "@/lib/admin/draft-store";
import type { AdminReviewListItem } from "@/lib/reviews/queries";
import { reviewLanguage, reviewLanguageLabel } from "@/lib/reviews/translations";

export const REVIEWS_DRAFT_STORAGE_KEY = "adm-draft:reviews";
export const ORIGINAL_LOCALE = "original";

export type DraftCopy = { title: string; body: string };

const store = createDraftStore(REVIEWS_DRAFT_STORAGE_KEY);
const SEP = "\u001f";

function fieldId(reviewId: string, locale: string, field: "title" | "body"): string {
  return `${reviewId}${SEP}${locale}${SEP}${field}`;
}

function parseFieldId(itemId: string): { reviewId: string; locale: string; field: "title" | "body" } | null {
  const [reviewId, locale, field] = itemId.split(SEP);
  if (!reviewId || !locale || (field !== "title" && field !== "body")) return null;
  return { reviewId, locale, field };
}

export function savedCopy(item: AdminReviewListItem, locale: string): DraftCopy {
  if (locale === ORIGINAL_LOCALE) return { title: item.title, body: item.body };
  const row = item.translations.find((entry) => entry.locale.toLowerCase() === locale);
  return row ? { title: row.title, body: row.body } : { title: "", body: "" };
}

function snapshot(): DraftSnapshot {
  store.hydrate();
  return store.getSnapshot();
}

function fieldOf(reviewId: string, locale: string, field: "title" | "body") {
  return snapshot()[fieldId(reviewId, locale, field)];
}

export const reviewsDraftStore = {
  subscribe: store.subscribe,
  getSnapshot: store.getSnapshot,
  getServerSnapshot: store.getServerSnapshot,
  hasDrafts() {
    return Object.keys(snapshot()).length > 0;
  },
  reviewIds() {
    const ids = new Set<string>();
    for (const itemId of Object.keys(snapshot())) {
      const parsed = parseFieldId(itemId);
      if (parsed) ids.add(parsed.reviewId);
    }
    return [...ids];
  },
  dirtyLocales(reviewId: string) {
    const locales = new Set<string>();
    for (const itemId of Object.keys(snapshot())) {
      const parsed = parseFieldId(itemId);
      if (parsed?.reviewId === reviewId) locales.add(parsed.locale);
    }
    return [...locales];
  },
  getCopy(reviewId: string, locale: string, saved?: DraftCopy): DraftCopy | null {
    const title = fieldOf(reviewId, locale, "title");
    const body = fieldOf(reviewId, locale, "body");
    if (!title && !body) return null;
    return {
      title: title?.value ?? saved?.title ?? "",
      body: body?.value ?? saved?.body ?? "",
    };
  },
  getBase(reviewId: string, locale: string, saved?: DraftCopy): DraftCopy | null {
    const title = fieldOf(reviewId, locale, "title");
    const body = fieldOf(reviewId, locale, "body");
    if (!title && !body) return null;
    return {
      title: title?.base ?? saved?.title ?? "",
      body: body?.base ?? saved?.body ?? "",
    };
  },
  readCopy(reviewId: string, locale: string, saved: DraftCopy): DraftCopy {
    return this.getCopy(reviewId, locale, saved) ?? saved;
  },
  set(reviewId: string, locale: string, field: "title" | "body", value: string, saved: DraftCopy) {
    const currentTitle = fieldOf(reviewId, locale, "title");
    const currentBody = fieldOf(reviewId, locale, "body");
    const titleBase = currentTitle?.base ?? saved.title;
    const bodyBase = currentBody?.base ?? saved.body;
    const titleValue = field === "title" ? value : (currentTitle?.value ?? saved.title);
    const bodyValue = field === "body" ? value : (currentBody?.value ?? saved.body);
    store.set(fieldId(reviewId, locale, "title"), { base: titleBase, value: titleValue });
    store.set(fieldId(reviewId, locale, "body"), { base: bodyBase, value: bodyValue });
    if (sameText(titleValue, titleBase) && sameText(bodyValue, bodyBase)) {
      store.reset(fieldId(reviewId, locale, "title"));
      store.reset(fieldId(reviewId, locale, "body"));
    }
  },
  rebase(reviewId: string, locale: string, nextBase: DraftCopy) {
    const title = fieldOf(reviewId, locale, "title");
    const body = fieldOf(reviewId, locale, "body");
    if (!title && !body) return;
    store.set(fieldId(reviewId, locale, "title"), {
      base: nextBase.title,
      value: title?.value ?? nextBase.title,
    });
    store.set(fieldId(reviewId, locale, "body"), {
      base: nextBase.body,
      value: body?.value ?? nextBase.body,
    });
  },
  discardReview(reviewId: string) {
    for (const itemId of Object.keys(snapshot())) {
      const parsed = parseFieldId(itemId);
      if (parsed?.reviewId === reviewId) store.reset(itemId);
    }
  },
  discardAll() {
    store.reset();
  },
  markSaved(reviewId: string, locale: string, sent: DraftCopy) {
    const title = fieldOf(reviewId, locale, "title");
    const body = fieldOf(reviewId, locale, "body");
    if (!title && !body) return;
    store.markSaved(fieldId(reviewId, locale, "title"), sent.title);
    store.markSaved(fieldId(reviewId, locale, "body"), sent.body);
  },
  resetForTests() {
    store.resetForTests();
  },
};

export function useReviewsDrafts() {
  return useSyncExternalStore(
    reviewsDraftStore.subscribe,
    reviewsDraftStore.getSnapshot,
    reviewsDraftStore.getServerSnapshot,
  );
}

function currentCopyFromSaved(
  copy: {
    title: string;
    body: string;
    translations: { locale: string; title: string; body: string }[];
  },
  locale: string,
): DraftCopy {
  if (locale === ORIGINAL_LOCALE) return { title: copy.title, body: copy.body };
  const row = copy.translations.find((entry) => entry.locale.toLowerCase() === locale);
  return row ? { title: row.title, body: row.body } : { title: "", body: "" };
}

export async function saveReview(input: {
  reviewId: string;
  item?: AdminReviewListItem;
  onItemChange?: (patch: Partial<AdminReviewListItem>) => void;
}): Promise<{ saved: boolean; error?: string }> {
  const locales = reviewsDraftStore.dirtyLocales(input.reviewId);
  const copies = locales.flatMap((locale) => {
    const saved = input.item
      ? savedCopy(input.item, locale)
      : reviewsDraftStore.getBase(input.reviewId, locale);
    if (!saved) return [];
    const value = reviewsDraftStore.readCopy(input.reviewId, locale, saved);
    const base = reviewsDraftStore.getBase(input.reviewId, locale, saved) ?? saved;
    return [{
      locale,
      title: value.title,
      body: value.body,
      baseTitle: base.title,
      baseBody: base.body,
    }];
  });
  if (copies.length === 0) return { saved: true };

  const empty = copies.find((copy) => !copy.body.trim());
  if (empty) {
    const languageCode =
      empty.locale !== ORIGINAL_LOCALE
        ? empty.locale
        : input.item
          ? reviewLanguage(input.item)
          : null;
    return {
      saved: false,
      error: languageCode
        ? `Add text in ${reviewLanguageLabel(languageCode)} before saving.`
        : "Add text before saving.",
    };
  }

  const result = await saveProductReviewCopyAction({ reviewId: input.reviewId, copies });
  if (result.copy) {
    input.onItemChange?.({
      locale: result.copy.locale,
      localeConfirmed: result.copy.localeConfirmed,
      title: result.copy.title,
      body: result.copy.body,
      translations: result.copy.translations,
    });
  }
  if (result.error) {
    if (result.copy) {
      for (const locale of locales) {
        reviewsDraftStore.rebase(
          input.reviewId,
          locale,
          currentCopyFromSaved(result.copy, locale),
        );
      }
    }
    return { saved: false, error: result.error };
  }
  for (const copy of copies) {
    reviewsDraftStore.markSaved(input.reviewId, copy.locale, { title: copy.title, body: copy.body });
  }
  return { saved: true };
}
