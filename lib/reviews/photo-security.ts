import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";

import { env } from "@/lib/env";
import {
  REVIEW_PHOTO_RATE_LIMITS,
  type ReviewUploadSignalType,
} from "@/lib/reviews/photo-config";

/**
 * Material for review-photo HMAC. Prefer REVIEW_PHOTO_HMAC_SECRET; fall back to
 * ADMIN_SESSION_SECRET only as raw material — never sign with that secret
 * directly. Derived key = HMAC(material, "synarava:review-photo:v1").
 */
function uploadSecretMaterial(): string {
  const dedicated = process.env.REVIEW_PHOTO_HMAC_SECRET?.trim();
  if (dedicated && dedicated.length >= 32) return dedicated;
  const secret = env.ADMIN_SESSION_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "REVIEW_PHOTO_HMAC_SECRET or ADMIN_SESSION_SECRET must be set for review photo signing.",
    );
  }
  return "synarava-dev-review-upload-secret-do-not-use-in-prod";
}

const REVIEW_PHOTO_KEY_INFO = "synarava:review-photo:v1";

/** Derived MAC key — raw ADMIN_SESSION_SECRET alone cannot forge tokens. */
export function reviewPhotoMacKey(): Buffer {
  return createHmac("sha256", uploadSecretMaterial()).update(REVIEW_PHOTO_KEY_INFO).digest();
}

/** Hash IP with the derived key — never store raw IP on ReviewUploadEvent. */
export function hashReviewUploadIp(ip: string): string {
  return createHash("sha256")
    .update(`review-upload-ip:`)
    .update(reviewPhotoMacKey())
    .update(`:${ip}`)
    .digest("hex");
}

/**
 * Timing token payload is `<startedAtMs>:<productSlug>` so a token cannot be
 * reused across products. Signature uses the derived review-photo MAC key.
 */
export function createReviewFormTimingToken(
  productSlug: string,
  now = Date.now(),
): string {
  const slug = productSlug.trim();
  const payload = `${now}:${slug}`;
  const sig = createHmac("sha256", reviewPhotoMacKey()).update(payload).digest("hex");
  return `${payload}.${sig}`;
}

export type TimingTokenCheck =
  | { ok: true }
  | { ok: false; reason: "missing" | "invalid" | "too_fast" | "expired" };

export function verifyReviewFormTimingToken(
  token: string | null | undefined,
  productSlug: string,
  now = Date.now(),
): TimingTokenCheck {
  if (!token || typeof token !== "string") return { ok: false, reason: "missing" };
  const lastDot = token.lastIndexOf(".");
  if (lastDot <= 0) return { ok: false, reason: "invalid" };
  const payload = token.slice(0, lastDot);
  const sig = token.slice(lastDot + 1);
  if (!payload || !sig) return { ok: false, reason: "invalid" };

  const expected = createHmac("sha256", reviewPhotoMacKey()).update(payload).digest("hex");
  const left = Buffer.from(sig);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) {
    return { ok: false, reason: "invalid" };
  }

  const colon = payload.indexOf(":");
  if (colon <= 0) return { ok: false, reason: "invalid" };
  const startedAt = Number(payload.slice(0, colon));
  const tokenSlug = payload.slice(colon + 1);
  if (!Number.isFinite(startedAt) || !tokenSlug) return { ok: false, reason: "invalid" };
  if (tokenSlug !== productSlug.trim()) return { ok: false, reason: "invalid" };

  const age = now - startedAt;
  if (age < REVIEW_PHOTO_RATE_LIMITS.minFormOpenMs) return { ok: false, reason: "too_fast" };
  if (age > REVIEW_PHOTO_RATE_LIMITS.maxFormOpenMs) return { ok: false, reason: "expired" };
  return { ok: true };
}

export function uniqueSignals(
  signals: ReviewUploadSignalType[],
): ReviewUploadSignalType[] {
  return [...new Set(signals)];
}

/** cuid-compatible review id from crypto.randomUUID (not Math.random). */
export function createReviewId(): string {
  return `c${randomUUID().replace(/-/g, "")}`;
}
