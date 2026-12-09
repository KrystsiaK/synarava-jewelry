import { headers } from "next/headers";

import {
  REVIEW_PHOTO_LIMITS,
  REVIEW_PHOTO_TRANSPORT,
} from "@/lib/reviews/photo-config";
import {
  collectReviewPhotoParts,
  submitProductReviewWithPhotos,
} from "@/lib/reviews/submit-with-photos";
import { getTrustedClientIp } from "@/lib/security/request-ip";

export const runtime = "nodejs";

/**
 * Dedicated review submit path for photo uploads.
 * Does NOT raise global serverActions.bodySizeLimit (still 12mb).
 * @see REVIEW_PHOTO_TRANSPORT
 */
export async function POST(request: Request) {
  const contentLengthHeader = request.headers.get("content-length");
  const contentLength = contentLengthHeader ? Number(contentLengthHeader) : null;
  if (
    contentLength != null &&
    Number.isFinite(contentLength) &&
    contentLength > REVIEW_PHOTO_LIMITS.maxRequestBodyBytes
  ) {
    return Response.json(
      { notice: "rateLimited" },
      { status: 413 },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json({ notice: "checkFields" }, { status: 400 });
  }

  const headerList = await headers();
  const ip = getTrustedClientIp(headerList);
  const photos = collectReviewPhotoParts(formData);

  const fields: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string") fields[key] = value;
  }

  const result = await submitProductReviewWithPhotos({
    fields,
    photos,
    ip,
    contentLength,
  });

  const status =
    result.notice === "rateLimited"
      ? 429
      : result.notice === "checkFields" || result.notice === "productNotReady"
        ? 400
        : result.notice === "publishFailed"
          ? 500
          : 200;

  return Response.json(result, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Review-Transport": REVIEW_PHOTO_TRANSPORT.chosenPath,
    },
  });
}
