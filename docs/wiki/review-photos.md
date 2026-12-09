# Review photos

Anonymous product-review photo uploads (max 3). Highest-sensitivity public write path: unverified email, untrusted bytes.

## Transport

| Cap | Value | Where |
|-----|-------|-------|
| Next `serverActions.bodySizeLimit` | **12mb** (unchanged) | `next.config.ts` |
| Next `proxyClientMaxBodySize` | **12mb** (admin SA proxy) | `next.config.ts` |
| Review photo request | ≤ **13 MB** streamed body | counted while reading; `Content-Length` is a fast-path only |
| Per file / total photos | ≤ 5 MB / ≤ 12 MB | `lib/reviews/photo-config.ts` |

**Chosen path:** `POST /api/reviews` route handler (`REVIEW_PHOTO_TRANSPORT`). Raising the global Server Action body limit for all actions was rejected so admin SA stays at 12mb.

Body size is enforced by streaming the request with a byte counter (`readRequestBodyLimited`) before `formData()`. Chunked uploads without `Content-Length` and falsely low `Content-Length` cannot bypass the cap.

## Pipeline

1. Stream body cap → multipart `photos` parts (empty parts count toward the 3-file cap).
2. If `(productId, email)` already exists → neutral success, **no** decode/upload.
3. Consent checkbox is shown only when ≥1 photo is selected (client); required when shown. Server still rejects photos without consent.
4. Signed `formTiming` token (`startedAt:productSlug`, ≥ 3s open) via **derived** HMAC key `HMAC(secret, "synarava:review-photo:v1")` — never the raw `ADMIN_SESSION_SECRET`.
5. Sharp decode (`failOn: "error"`, `limitInputPixels` ≤ 25MP, `sequentialRead`); allow jpeg/png/webp only; reject animated/pages>1, SVG, short edge < 64px. Trailing polyglot data → `polyglot_or_bomb` **signal** (still accepted); re-encode strips the tail.
6. Re-encode WebP (long edge ≤ 1600); strip EXIF/GPS/ICC; never store original bytes.
7. Put S3 keys → single create core (`upsertLocalProductReview` with optional `reviewId` + photos). On DB failure, delete uploaded keys.
8. Any photo forces review status **PENDING**. Published text-only reviews use `moderatedBy: "auto"`.

## Serving

- `/media/review-photo/<photoId>` — **PUBLISHED only** for everyone (including admins). No admin-session branch.
- `/account/review-photo/<photoId>` — signed-in **author** draft thumbs only: customer session + `customer.email == review.authorEmail` and status **not** `HIDDEN`; else 404. Headers: `nosniff`, `CSP sandbox`, `Cache-Control: private, no-store`. Admin cookie path is not used.
- `/admin/api/review-photo/<photoId>` — admin moderation thumbnails; `requireAdminSession`; any review status; `Cache-Control: private, no-store`.
- Admin session cookie path stays **`/admin`** (same as staging) so the cookie is never sent to `/media/*` or `/account/*`.
- Headers: `Content-Type: image/webp`, `X-Content-Type-Options: nosniff`, `CSP: default-src 'none'; sandbox`.

Open `/media/<key>` remains for admin product uploads under `uploads/` only (`isSafeUploadKey`).

## Draft cards (storefront)

- **Signed-in buyer** (same as `/profile`: Shopify customer session → profile `emailAddress`): server loads that customer's **PENDING** reviews for the product (never `HIDDEN`). Photos via `/account/review-photo/<id>`.
- **Anonymous**: after create, API may return `reviewId` (not a public data grant). Client stores `synarava:review-drafts:v1` with zod-validated fields + ≤3 JPEG data-URL thumbs (≤160px, q0.7). No email, no original files. Cleared when the id appears in published reviews, after 30 days, via “Hide on this device”, or thumbs dropped on quota errors.
- Server never serves an anonymous draft by id (no IDOR).

## Signals (`ReviewUploadEvent`)

Deterministic, no third-party scanners. IP stored as salted hash only (salt = derived MAC key).

| Signal | Threshold / rule |
|--------|------------------|
| `duplicate_sha256` | Same encoded hash already on another review |
| `mime_mismatch` | Claimed image MIME/extension ≠ byte format |
| `polyglot_or_bomb` | Trailing payload (accepted + flagged) or pixel bomb (rejected) |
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

Prefer `REVIEW_PHOTO_HMAC_SECRET` (≥32 chars) as material for the derived review-photo MAC key.
Falls back to `ADMIN_SESSION_SECRET` as **material only** — tokens signed with the raw secret are rejected.
Staging needs the usual `S3_*` bucket vars (see `docs/runbooks/deploy.md`); upload credentials must be present on the Railway service — Cursor agent environments often lack write keys by design.
