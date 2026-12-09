import { randomUUID } from "node:crypto";

import { DeleteObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";

import { getS3, getS3Bucket } from "@/lib/s3";

const SAFE_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

/** Review photo keys are server-generated — never built from user filenames. */
export function buildReviewPhotoStorageKey(reviewId: string): string {
  if (!reviewId || !SAFE_SEGMENT.test(reviewId)) {
    throw new Error("Invalid review id for storage key.");
  }
  return `reviews/${reviewId}/${randomUUID()}.webp`;
}

export function isSafeReviewPhotoKey(key: string): boolean {
  if (!key || key.includes("\\") || key.includes("\0") || key.includes("//")) return false;
  const parts = key.split("/");
  if (parts.length !== 3 || parts[0] !== "reviews") return false;
  return parts.every((part) => part.length > 0 && part !== "." && part !== ".." && SAFE_SEGMENT.test(part))
    && parts[2]!.endsWith(".webp");
}

export async function putReviewPhotoObject(input: {
  storageKey: string;
  body: Buffer;
}): Promise<void> {
  if (!isSafeReviewPhotoKey(input.storageKey)) {
    throw new Error("Refusing unsafe review photo key.");
  }
  await getS3().send(
    new PutObjectCommand({
      Bucket: getS3Bucket(),
      Key: input.storageKey,
      Body: input.body,
      ContentType: "image/webp",
      CacheControl: "private, no-store",
    }),
  );
}

export async function deleteReviewPhotoObject(storageKey: string): Promise<void> {
  if (!isSafeReviewPhotoKey(storageKey)) return;
  await getS3().send(
    new DeleteObjectCommand({
      Bucket: getS3Bucket(),
      Key: storageKey,
    }),
  );
}

export async function deleteReviewPhotoObjects(storageKeys: string[]): Promise<void> {
  await Promise.all(storageKeys.map((key) => deleteReviewPhotoObject(key)));
}
