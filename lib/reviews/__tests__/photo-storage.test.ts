import { describe, expect, it } from "vitest";

import {
  buildReviewPhotoStorageKey,
  isSafeReviewPhotoKey,
} from "@/lib/reviews/photo-storage";

describe("review photo storage keys", () => {
  it("builds reviews/<reviewId>/<uuid>.webp without user filename", () => {
    const key = buildReviewPhotoStorageKey("clreviewid0001");
    expect(key).toMatch(/^reviews\/clreviewid0001\/[0-9a-f-]+\.webp$/i);
    expect(isSafeReviewPhotoKey(key)).toBe(true);
  });

  it("rejects path traversal and uploads/ keys", () => {
    expect(isSafeReviewPhotoKey("reviews/../etc/passwd")).toBe(false);
    expect(isSafeReviewPhotoKey("uploads/products/x.webp")).toBe(false);
    expect(isSafeReviewPhotoKey("reviews/id/x.jpg")).toBe(false);
  });
});
