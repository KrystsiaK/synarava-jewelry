import { describe, expect, it } from "vitest";

import {
  REVIEW_DRAFT_STORAGE_KEY,
  loadReviewDrafts,
  reviewDraftSchema,
  saveReviewDraft,
} from "@/lib/reviews/draft-storage";

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return [...map.keys()][index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

const validDraft = {
  reviewId: "rev_abc12345",
  productSlug: "lava-ring",
  rating: 5,
  title: "Nice",
  body: "Loved it",
  authorName: "Ana",
  createdAt: new Date().toISOString(),
  thumbs: ["data:image/jpeg;base64,abc"],
};

describe("review draft localStorage schema", () => {
  it("rejects garbage JSON by clearing the key", () => {
    const storage = memoryStorage({ [REVIEW_DRAFT_STORAGE_KEY]: "{not-json" });
    expect(loadReviewDrafts(storage)).toEqual([]);
    expect(storage.getItem(REVIEW_DRAFT_STORAGE_KEY)).toBeNull();
  });

  it("rejects a huge hostile payload", () => {
    const huge = JSON.stringify([
      {
        ...validDraft,
        thumbs: [`data:image/jpeg;base64,${"x".repeat(50_000)}`],
      },
    ]);
    const storage = memoryStorage({ [REVIEW_DRAFT_STORAGE_KEY]: huge });
    expect(loadReviewDrafts(storage)).toEqual([]);
    expect(storage.getItem(REVIEW_DRAFT_STORAGE_KEY)).toBeNull();
  });

  it("rejects a foreign shape (email / extra secrets)", () => {
    const result = reviewDraftSchema.safeParse({
      ...validDraft,
      authorEmail: "secret@example.com",
    });
    // Zod strips unknown by default in v3; ensure email is never part of output.
    if (result.success) {
      expect(result.data).not.toHaveProperty("authorEmail");
    }
    const bad = reviewDraftSchema.safeParse({
      reviewId: "x",
      productSlug: "",
      rating: 9,
      authorName: "",
      createdAt: "yesterday",
      thumbs: ["http://evil.example/a.jpg"],
    });
    expect(bad.success).toBe(false);
  });

  it("round-trips a valid draft without email", () => {
    const storage = memoryStorage();
    saveReviewDraft(validDraft, storage);
    const loaded = loadReviewDrafts(storage);
    expect(loaded).toHaveLength(1);
    expect(loaded[0]?.reviewId).toBe(validDraft.reviewId);
    expect(JSON.stringify(loaded)).not.toMatch(/authorEmail|@example\.com/);
  });
});
