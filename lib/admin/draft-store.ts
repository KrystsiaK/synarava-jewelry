import { z } from "zod";

export const REVIEWS_DRAFT_STORAGE_KEY = "adm-draft:reviews";

export type DraftCopy = { title: string; body: string };
export type DraftField = "title" | "body";

type FieldDraft = { base: string; value: string };
type LocaleDraft = { title?: FieldDraft; body?: FieldDraft };
type ReviewDraft = Record<string, LocaleDraft>;
export type ReviewsDraftSnapshot = Record<string, ReviewDraft>;

const fieldSchema = z.object({ base: z.string(), value: z.string() });
const localeSchema = z
  .object({
    title: fieldSchema.optional(),
    body: fieldSchema.optional(),
  })
  .refine((row) => Boolean(row.title || row.body));
const storedSchema = z.record(z.string(), z.record(z.string(), localeSchema));

const EMPTY: ReviewsDraftSnapshot = {};

/** Line endings match; surrounding space is kept. */
export function sameText(left: string, right: string): boolean {
  return normalizeNewlines(left) === normalizeNewlines(right);
}

function normalizeNewlines(value: string): string {
  return value.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

function canUseStorage(): boolean {
  return typeof window !== "undefined";
}

function localeIsClean(draft: LocaleDraft, base: DraftCopy): boolean {
  const title = draft.title?.value ?? base.title;
  const body = draft.body?.value ?? base.body;
  return sameText(title, base.title) && sameText(body, base.body);
}

export function createReviewsDraftStore() {
  let state: ReviewsDraftSnapshot = EMPTY;
  let snapshot: ReviewsDraftSnapshot = EMPTY;
  let hydrated = false;
  const listeners = new Set<() => void>();

  function emit() {
    snapshot = state;
    for (const listener of listeners) listener();
  }

  function persist() {
    if (!canUseStorage()) return;
    try {
      if (Object.keys(state).length === 0) {
        sessionStorage.removeItem(REVIEWS_DRAFT_STORAGE_KEY);
        return;
      }
      sessionStorage.setItem(REVIEWS_DRAFT_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Memory stays the source of truth when storage is missing or full.
    }
  }

  function replace(next: ReviewsDraftSnapshot) {
    state = next;
    persist();
    emit();
  }

  function hydrate() {
    if (hydrated || !canUseStorage()) return;
    hydrated = true;
    try {
      const raw = sessionStorage.getItem(REVIEWS_DRAFT_STORAGE_KEY);
      if (!raw) return;
      const parsed = storedSchema.safeParse(JSON.parse(raw));
      if (!parsed.success) {
        sessionStorage.removeItem(REVIEWS_DRAFT_STORAGE_KEY);
        return;
      }
      state = parsed.data;
      emit();
    } catch {
      try {
        sessionStorage.removeItem(REVIEWS_DRAFT_STORAGE_KEY);
      } catch {
        // Ignore storage failures on read.
      }
    }
  }

  function reviewOf(reviewId: string): ReviewDraft {
    return state[reviewId] ?? {};
  }

  return {
    subscribe(listener: () => void) {
      hydrate();
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot() {
      return snapshot;
    },
    getServerSnapshot() {
      return EMPTY;
    },
    hydrate,
    hasDrafts() {
      return Object.keys(state).length > 0;
    },
    reviewIds() {
      return Object.keys(state);
    },
    dirtyLocales(reviewId: string) {
      return Object.keys(reviewOf(reviewId));
    },
    getCopy(reviewId: string, locale: string): DraftCopy | null {
      const draft = reviewOf(reviewId)[locale];
      if (!draft?.title || !draft.body) return null;
      return { title: draft.title.value, body: draft.body.value };
    },
    getBase(reviewId: string, locale: string): DraftCopy | null {
      const draft = reviewOf(reviewId)[locale];
      if (!draft?.title || !draft.body) return null;
      return { title: draft.title.base, body: draft.body.base };
    },
    set(reviewId: string, locale: string, field: DraftField, value: string, saved: DraftCopy) {
      const currentReview = reviewOf(reviewId);
      const current = currentReview[locale];
      const titleBase = current?.title?.base ?? saved.title;
      const bodyBase = current?.body?.base ?? saved.body;
      const nextLocale: LocaleDraft = {
        title: {
          base: titleBase,
          value: field === "title" ? value : (current?.title?.value ?? saved.title),
        },
        body: {
          base: bodyBase,
          value: field === "body" ? value : (current?.body?.value ?? saved.body),
        },
      };
      const nextReview = { ...currentReview };
      if (localeIsClean(nextLocale, { title: titleBase, body: bodyBase })) {
        delete nextReview[locale];
      } else {
        nextReview[locale] = nextLocale;
      }
      const next = { ...state };
      if (Object.keys(nextReview).length === 0) delete next[reviewId];
      else next[reviewId] = nextReview;
      replace(next);
    },
    undo(reviewId: string, locale: string) {
      const currentReview = { ...reviewOf(reviewId) };
      delete currentReview[locale];
      const next = { ...state };
      if (Object.keys(currentReview).length === 0) delete next[reviewId];
      else next[reviewId] = currentReview;
      replace(next);
    },
    discardReview(reviewId: string) {
      if (!(reviewId in state)) return;
      const next = { ...state };
      delete next[reviewId];
      replace(next);
    },
    discardAll() {
      replace(EMPTY);
    },
    rebase(reviewId: string, locale: string, saved: DraftCopy) {
      const current = reviewOf(reviewId)[locale];
      if (!current) return;
      const titleValue = current.title?.value ?? saved.title;
      const bodyValue = current.body?.value ?? saved.body;
      if (sameText(titleValue, saved.title) && sameText(bodyValue, saved.body)) {
        this.undo(reviewId, locale);
        return;
      }
      replace({
        ...state,
        [reviewId]: {
          ...reviewOf(reviewId),
          [locale]: {
            title: { base: saved.title, value: titleValue },
            body: { base: saved.body, value: bodyValue },
          },
        },
      });
    },
    markSaved(reviewId: string, locale: string, sent: DraftCopy) {
      const current = reviewOf(reviewId)[locale];
      if (!current) return;
      const titleValue = current.title?.value ?? sent.title;
      const bodyValue = current.body?.value ?? sent.body;
      if (sameText(titleValue, sent.title) && sameText(bodyValue, sent.body)) {
        this.undo(reviewId, locale);
        return;
      }
      const nextLocale: LocaleDraft = {
        title: { base: sent.title, value: titleValue },
        body: { base: sent.body, value: bodyValue },
      };
      replace({
        ...state,
        [reviewId]: { ...reviewOf(reviewId), [locale]: nextLocale },
      });
    },
    resetForTests() {
      hydrated = false;
      state = EMPTY;
      snapshot = EMPTY;
      if (canUseStorage()) {
        try {
          sessionStorage.removeItem(REVIEWS_DRAFT_STORAGE_KEY);
        } catch {
          // Tests still reset memory.
        }
      }
      emit();
    },
    readCopy(reviewId: string, locale: string, saved: DraftCopy): DraftCopy {
      const draft = reviewOf(reviewId)[locale];
      if (!draft?.title || !draft.body) return saved;
      return { title: draft.title.value, body: draft.body.value };
    },
  };
}

export const reviewsDraftStore = createReviewsDraftStore();
