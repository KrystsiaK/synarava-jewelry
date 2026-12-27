"use client";

import { useSyncExternalStore } from "react";

import { saveProductReviewCopyAction } from "@/app/admin/actions/reviews";
import { createDraftStore, sameText } from "@/lib/admin/draft-store";
import type { AdminReviewListItem } from "@/lib/reviews/queries";
import { reviewLanguage, reviewLanguageLabel } from "@/lib/reviews/translations";

export const REVIEWS_DRAFT_STORAGE_KEY = "adm-draft:reviews";
export const ORIGINAL_LOCALE = "original";

export type DraftCopy = { title: string; body: string };

const store = createDraftStore(REVIEWS_DRAFT_STORAGE_KEY);
const SEP = "\u001f";

/** Title and text are one draft: an untouched half keeps its saved text off this page too. */
function draftId(reviewId: string, locale: string): string {
  return `${reviewId}${SEP}${locale}`;
}

function pack(copy: DraftCopy): string {
  return `${copy.title}${SEP}${copy.body}`;
}

function unpack(text: string): DraftCopy {
  const at = text.indexOf(SEP);
  return { title: text.slice(0, at), body: text.slice(at + 1) };
}

function draftOf(reviewId: string, locale: string): { base: DraftCopy; value: DraftCopy } | null {
  const draft = store.getSnapshot()[draftId(reviewId, locale)];
  return draft ? { base: unpack(draft.base), value: unpack(draft.value) } : null;
}

export function savedCopy(
  item: Pick<AdminReviewListItem, "title" | "body"> & { translations: (DraftCopy & { locale: string })[] },
  locale: string,
): DraftCopy {
  if (locale === ORIGINAL_LOCALE) return { title: item.title, body: item.body };
  const row = item.translations.find((entry) => entry.locale.toLowerCase() === locale);
  return row ? { title: row.title, body: row.body } : { title: "", body: "" };
}

export const reviewsDraftStore = {
  subscribe: store.subscribe,
  getSnapshot: store.getSnapshot,
  getServerSnapshot: store.getServerSnapshot,
  hasDrafts() {
    return Object.keys(store.getSnapshot()).length > 0;
  },
  reviewIds() {
    return [...new Set(Object.keys(store.getSnapshot()).map((id) => id.split(SEP)[0]))];
  },
  dirtyLocales(reviewId: string) {
    return Object.keys(store.getSnapshot())
      .map((id) => id.split(SEP))
      .filter(([id]) => id === reviewId)
      .map(([, locale]) => locale);
  },
  getCopy(reviewId: string, locale: string): DraftCopy | null {
    return draftOf(reviewId, locale)?.value ?? null;
  },
  getBase(reviewId: string, locale: string): DraftCopy | null {
    return draftOf(reviewId, locale)?.base ?? null;
  },
  readCopy(reviewId: string, locale: string, saved: DraftCopy): DraftCopy {
    return this.getCopy(reviewId, locale) ?? saved;
  },
  set(reviewId: string, locale: string, field: "title" | "body", value: string, saved: DraftCopy) {
    const draft = draftOf(reviewId, locale) ?? { base: saved, value: saved };
    store.set(draftId(reviewId, locale), {
      base: pack(draft.base),
      value: pack({ ...draft.value, [field]: value }),
    });
  },
  /** Someone else saved first: keep what was typed here, take their text in the untouched half. */
  rebase(reviewId: string, locale: string, nextBase: DraftCopy) {
    const draft = draftOf(reviewId, locale);
    if (!draft) return;
    const keep = (field: "title" | "body") =>
      sameText(draft.value[field], draft.base[field]) ? nextBase[field] : draft.value[field];
    store.set(draftId(reviewId, locale), {
      base: pack(nextBase),
      value: pack({ title: keep("title"), body: keep("body") }),
    });
  },
  discardReview(reviewId: string) {
    for (const locale of this.dirtyLocales(reviewId)) store.reset(draftId(reviewId, locale));
  },
  discardAll() {
    store.reset();
  },
  markSaved(reviewId: string, locale: string, sent: DraftCopy) {
    store.markSaved(draftId(reviewId, locale), pack(sent));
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

export async function saveReview(input: {
  reviewId: string;
  item?: AdminReviewListItem;
  onItemChange?: (patch: Partial<AdminReviewListItem>) => void;
}): Promise<{ saved: boolean; error?: string }> {
  const locales = reviewsDraftStore.dirtyLocales(input.reviewId);
  const copies = locales.flatMap((locale) => {
    const value = reviewsDraftStore.getCopy(input.reviewId, locale);
    const base = reviewsDraftStore.getBase(input.reviewId, locale);
    if (!value || !base) return [];
    return [{ locale, ...value, baseTitle: base.title, baseBody: base.body }];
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

  // A lost connection must not replace the screen or stop Save all: the draft stays.
  const result = await saveProductReviewCopyAction({ reviewId: input.reviewId, copies }).catch(
    (): Awaited<ReturnType<typeof saveProductReviewCopyAction>> => ({
      error: "Could not reach the server. Your text is kept, save again.",
    }),
  );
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
          savedCopy(result.copy, locale),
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
