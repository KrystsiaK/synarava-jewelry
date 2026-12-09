# Review photos

Anonymous product-review photo uploads (max 3). Highest-sensitivity public write path: unverified email, untrusted bytes.

## Transport

| Cap | Value | Where |
|-----|-------|-------|
| Next `serverActions.bodySizeLimit` | **12mb** (unchanged) | `next.config.ts` |
| Next `proxyClientMaxBodySize` | **12mb** (admin SA proxy) | `next.config.ts` |
| Review photo request | ≤ **13 MB** Content-Length | checked before parse |
| Per file / total photos | ≤ 5 MB / ≤ 12 MB | `lib/reviews/photo-config.ts` |

**Chosen path:** `POST /api/reviews` route handler (`REVIEW_PHOTO_TRANSPORT`). Raising the global Server Action body limit for all actions was rejected so admin SA stays at 12mb.

## Pipeline

1. Content-Length gate → multipart `photos` parts (empty parts count toward the 3-file cap).
2. If `(productId, email)` already exists → neutral success, **no** decode/upload.
3. Consent checkbox required when any non-empty photo is present.
4. Signed `formTiming` token (≥ 3s open) via HMAC (`ADMIN_SESSION_SECRET`).
5. Sharp decode (`failOn: "error"`, `limitInputPixels` ≤ 25MP, `sequentialRead`); allow jpeg/png/webp only; reject animated/pages>1, SVG, polyglot tails, short edge < 64px.
6. Re-encode WebP (long edge ≤ 1600); strip EXIF/GPS/ICC; never store original bytes.
7. Put S3 keys → DB transaction. On DB failure, delete uploaded keys.
8. Any photo forces review status **PENDING**.

## Serving

- `/media/review-photo/<photoId>` — lookup by id; never concatenate user path segments.
- Anonymous: 200 only when review is `PUBLISHED`; else 404.
- Admin session: any status; `Cache-Control: private, no-store` when not published.
- Admin session cookie path is `/` (not `/admin`) so `/media/review-photo/*` receives it; logout also clears the legacy `/admin` path.
- Headers: `Content-Type: image/webp`, `X-Content-Type-Options: nosniff`, `CSP: default-src 'none'; sandbox`.

Open `/media/<key>` remains for admin product uploads under `uploads/` only (`isSafeUploadKey`).

## Signals (`ReviewUploadEvent`)

Deterministic, no third-party scanners. IP stored as salted hash only.

| Signal | Threshold / rule |
|--------|------------------|
| `duplicate_sha256` | Same encoded hash already on another review |
| `mime_mismatch` | Claimed MIME/extension ≠ sharp format |
| `polyglot_or_bomb` | Trailing payload or pixel bomb |
| `too_fast` | Submit < 3s after form token |
| `rate_limited` | IP / email / global photo caps |
| `ip_reject_flood` | ≥ 15 rejects / hour → block window |
| `consent_missing` | Photos without consent |
| `invalid_image` | Failed content validation |

Config: `REVIEW_PHOTO_RATE_LIMITS` in `lib/reviews/photo-config.ts`.

Flagged reviews cannot be published in one click — admin must confirm.

## Privacy

Consent copy ships in `messages/{en,pt,ru,de,fr,pl}.json`. Photos stay in our S3; no external NSFW/AI scanners.

## Secrets

Prefer `REVIEW_PHOTO_HMAC_SECRET` (≥32 chars) for timing tokens + IP hashing.
Falls back to `ADMIN_SESSION_SECRET` so staging can ship before a dedicated secret is set.
Staging needs the usual `S3_*` bucket vars (see `docs/runbooks/deploy.md`); upload credentials must be present on the Railway service — Cursor agent environments often lack write keys by design.
