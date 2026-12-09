import { GetObjectCommand } from "@aws-sdk/client-s3";

import { db } from "@/lib/db";
import { normalizeReviewEmail } from "@/lib/reviews/author";
import { isSafeReviewPhotoKey } from "@/lib/reviews/photo-storage";
import { getS3, getS3Bucket } from "@/lib/s3";
import { getShopifyCustomerProfile } from "@/lib/shopify/customer-account/api";
import { getShopifyCustomerSession } from "@/lib/shopify/customer-account/session";

export const runtime = "nodejs";

type Props = {
  params: Promise<{ photoId: string }>;
};

const PHOTO_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{7,63}$/;

/**
 * Author-only draft photo bytes.
 * 200 only when customer.email == review.authorEmail and status is not HIDDEN.
 * Public /media/review-photo stays PUBLISHED-only. Admin cookie path untouched.
 */
export async function GET(_request: Request, { params }: Props) {
  const session = await getShopifyCustomerSession();
  if (!session) {
    return new Response("Not found", { status: 404 });
  }
  const customer = await getShopifyCustomerProfile(session);
  const email = customer?.emailAddress?.emailAddress;
  if (!email) {
    return new Response("Not found", { status: 404 });
  }

  const { photoId } = await params;
  if (!photoId || !PHOTO_ID_RE.test(photoId)) {
    return new Response("Not found", { status: 404 });
  }

  const photo = await db.productReviewPhoto.findUnique({
    where: { id: photoId },
    select: {
      storageKey: true,
      review: { select: { status: true, authorEmail: true } },
    },
  });
  if (!photo || !isSafeReviewPhotoKey(photo.storageKey)) {
    return new Response("Not found", { status: 404 });
  }

  if (photo.review.status === "HIDDEN") {
    return new Response("Not found", { status: 404 });
  }

  if (normalizeReviewEmail(photo.review.authorEmail) !== normalizeReviewEmail(email)) {
    return new Response("Not found", { status: 404 });
  }

  try {
    const object = await getS3().send(
      new GetObjectCommand({
        Bucket: getS3Bucket(),
        Key: photo.storageKey,
      }),
    );
    if (!object.Body) {
      return new Response("Not found", { status: 404 });
    }

    const headers = new Headers({
      "Content-Type": "image/webp",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cache-Control": "private, no-store",
    });
    if (object.ContentLength != null) {
      headers.set("Content-Length", String(object.ContentLength));
    }

    return new Response(object.Body.transformToWebStream(), {
      status: 200,
      headers,
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
