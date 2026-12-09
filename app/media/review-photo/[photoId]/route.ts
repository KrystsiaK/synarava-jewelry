import { GetObjectCommand } from "@aws-sdk/client-s3";

import { db } from "@/lib/db";
import { isSafeReviewPhotoKey } from "@/lib/reviews/photo-storage";
import { getS3, getS3Bucket } from "@/lib/s3";

export const runtime = "nodejs";

type Props = {
  params: Promise<{ photoId: string }>;
};

const PHOTO_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{7,63}$/;

/** Public storefront photos — PUBLISHED only. No admin-session branch. */
export async function GET(_request: Request, { params }: Props) {
  const { photoId } = await params;
  if (!photoId || !PHOTO_ID_RE.test(photoId)) {
    return new Response("Not found", { status: 404 });
  }

  const photo = await db.productReviewPhoto.findUnique({
    where: { id: photoId },
    select: {
      storageKey: true,
      review: { select: { status: true } },
    },
  });
  if (!photo || !isSafeReviewPhotoKey(photo.storageKey)) {
    return new Response("Not found", { status: 404 });
  }

  if (photo.review.status !== "PUBLISHED") {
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
      "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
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
