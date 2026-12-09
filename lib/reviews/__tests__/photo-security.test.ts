import { describe, expect, it } from "vitest";

import {
  createReviewFormTimingToken,
  hashReviewUploadIp,
  verifyReviewFormTimingToken,
} from "@/lib/reviews/photo-security";

describe("review photo security helpers", () => {
  it("hashes IP with salt (not raw)", () => {
    const hash = hashReviewUploadIp("203.0.113.9");
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).not.toContain("203.0.113.9");
  });

  it("rejects too-fast timing tokens", () => {
    const token = createReviewFormTimingToken(Date.now());
    expect(verifyReviewFormTimingToken(token).ok).toBe(false);
    expect(verifyReviewFormTimingToken(token).ok === false && verifyReviewFormTimingToken(token)).toMatchObject({
      reason: "too_fast",
    });
  });

  it("accepts tokens older than 3s", () => {
    const token = createReviewFormTimingToken(Date.now() - 4_000);
    expect(verifyReviewFormTimingToken(token)).toEqual({ ok: true });
  });
});
