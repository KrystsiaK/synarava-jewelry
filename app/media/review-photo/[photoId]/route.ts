import { GetObjectCommand } from "@aws-sdk/client-s3";

import { getCurrentAdminSession } from "@/lib/auth/admin-session";
import { db } from "@/lib/db";
import { getS3, getS3Bucket } from "@/lib/s3";
import { isSafeReviewPhotoKey } from "@/lib/reviews/photo-storage";

export const runtime = "nodejs";

type Props = {
  params: Promise<{ photoId: string }>;
};

const PHOTO_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{7,63}$/;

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

  const isPublished = photo.review.status === "PUBLISHED";
  if (!isPublished) {
    const admin = await getCurrentAdminSession();
    if (!admin) {
      return new Response("Not found", { status: 404 });
    }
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
      "Cache-Control": isPublished
        ? "public, max-age=86400, stale-while-revalidate=604800"
        : "private, no-store",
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
