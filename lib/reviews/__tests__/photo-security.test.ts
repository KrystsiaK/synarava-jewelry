import { createHmac } from "node:crypto";

import { afterEach, describe, expect, it } from "vitest";

import {
  createReviewFormTimingToken,
  createReviewId,
  hashReviewUploadIp,
  reviewPhotoMacKey,
  verifyReviewFormTimingToken,
} from "@/lib/reviews/photo-security";

describe("review photo security helpers", () => {
  afterEach(() => {
    delete process.env.REVIEW_PHOTO_HMAC_SECRET;
  });

  it("hashes IP with salt (not raw)", () => {
    const hash = hashReviewUploadIp("203.0.113.9");
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).not.toContain("203.0.113.9");
  });

  it("rejects too-fast timing tokens", () => {
    const token = createReviewFormTimingToken("ring", Date.now());
    expect(verifyReviewFormTimingToken(token, "ring").ok).toBe(false);
    expect(verifyReviewFormTimingToken(token, "ring")).toMatchObject({
      reason: "too_fast",
    });
  });

  it("accepts tokens older than 3s for the matching productSlug", () => {
    const token = createReviewFormTimingToken("ring", Date.now() - 4_000);
    expect(verifyReviewFormTimingToken(token, "ring")).toEqual({ ok: true });
  });

  it("rejects a token signed with the raw ADMIN_SESSION_SECRET (not derived key)", () => {
    process.env.REVIEW_PHOTO_HMAC_SECRET = "x".repeat(32);
    const material = process.env.REVIEW_PHOTO_HMAC_SECRET;
    const payload = `${Date.now() - 5_000}:ring`;
    const rawSig = createHmac("sha256", material).update(payload).digest("hex");
    const forged = `${payload}.${rawSig}`;
    expect(verifyReviewFormTimingToken(forged, "ring").ok).toBe(false);

    // Derived-key token still works.
    const good = createReviewFormTimingToken("ring", Date.now() - 5_000);
    expect(verifyReviewFormTimingToken(good, "ring").ok).toBe(true);
    expect(reviewPhotoMacKey()).not.toEqual(Buffer.from(material));
  });

  it("rejects a token issued for a different productSlug", () => {
    const token = createReviewFormTimingToken("ring", Date.now() - 5_000);
    expect(verifyReviewFormTimingToken(token, "necklace").ok).toBe(false);
    expect(verifyReviewFormTimingToken(token, "necklace")).toMatchObject({
      reason: "invalid",
    });
  });

  it("createReviewId is UUID-based (no Math.random)", () => {
    const id = createReviewId();
    expect(id).toMatch(/^c[a-f0-9]{32}$/);
    expect(createReviewId()).not.toBe(id);
  });
});
