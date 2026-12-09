import { createHash, createHmac, timingSafeEqual } from "node:crypto";

import { env } from "@/lib/env";
import {
  REVIEW_PHOTO_RATE_LIMITS,
  type ReviewUploadSignalType,
} from "@/lib/reviews/photo-config";

/**
 * Prefer a dedicated review-photo secret so admin-session rotation does not
 * forge timing tokens or re-identify IP hashes. Falls back to ADMIN_SESSION_SECRET.
 */
function uploadSecret(): string {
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

/** Hash IP with a server salt — never store raw IP on ReviewUploadEvent. */
export function hashReviewUploadIp(ip: string): string {
  return createHash("sha256")
    .update(`review-upload-ip:${uploadSecret()}:${ip}`)
    .digest("hex");
}

export function createReviewFormTimingToken(now = Date.now()): string {
  const payload = String(now);
  const sig = createHmac("sha256", uploadSecret()).update(payload).digest("hex");
  return `${payload}.${sig}`;
}

export type TimingTokenCheck =
  | { ok: true }
  | { ok: false; reason: "missing" | "invalid" | "too_fast" | "expired" };

export function verifyReviewFormTimingToken(
  token: string | null | undefined,
  now = Date.now(),
): TimingTokenCheck {
  if (!token || typeof token !== "string") return { ok: false, reason: "missing" };
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return { ok: false, reason: "invalid" };
  const expected = createHmac("sha256", uploadSecret()).update(payload).digest("hex");
  const left = Buffer.from(sig);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) {
    return { ok: false, reason: "invalid" };
  }
  const startedAt = Number(payload);
  if (!Number.isFinite(startedAt)) return { ok: false, reason: "invalid" };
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
