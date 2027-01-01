import { randomUUID } from "node:crypto";
import path from "node:path";
import { PutObjectCommand } from "@aws-sdk/client-s3";

import { getCurrentAdminSession } from "@/lib/auth/admin-session";
import { db } from "@/lib/db";
import { resolveSiteVideoMimeType } from "@/lib/media/video-mime";
import { getS3, getS3Bucket, getS3PublicUrl } from "@/lib/s3";
import { isVideoSlotName, type SiteVideoSlot } from "@/lib/site-videos";

export const runtime = "nodejs";
export const maxDuration = 300;

const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
const IMMUTABLE_CACHE_CONTROL = "public, max-age=31536000, immutable";

function sanitizeBaseName(filename: string) {
  return filename
    .toLowerCase()
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "site-video";
}

function unchanged(reason: string) {
  return `${reason} Nothing changed.`;
}

async function readUploadBytes(file: File) {
  if (typeof file.arrayBuffer === "function") {
    return Buffer.from(await file.arrayBuffer());
  }
  return Buffer.from(await new Response(file).arrayBuffer());
}

/** Upload one site video through the app. Page and Shared saves store only the returned URL. */
export async function POST(request: Request) {
  const session = await getCurrentAdminSession();
  if (!session) return Response.json({ error: "Admin session expired." }, { status: 401 });

  try {
    const formData = await request.formData();
    const slotValue = String(formData.get("slot") ?? "");
    if (!isVideoSlotName(slotValue)) {
      throw new Error(unchanged("Unknown video slot."));
    }
    const slot: SiteVideoSlot = slotValue;

    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      throw new Error(unchanged("Choose a video to upload."));
    }
    if (file.size > MAX_VIDEO_BYTES) {
      throw new Error(unchanged(`“${file.name}” must be 100 MB or smaller.`));
    }

    const mimeType = resolveSiteVideoMimeType({ mimeType: file.type, filename: file.name });
    if (!mimeType) {
      throw new Error(unchanged(`“${file.name}” is not a supported MP4 or WebM video.`));
    }

    const extension = mimeType === "video/webm" ? ".webm" : ".mp4";
    const filename = `${sanitizeBaseName(file.name)}-${randomUUID()}${extension}`;
    const key = `uploads/videos/${slot}/${filename}`;

    await getS3().send(
      new PutObjectCommand({
        Bucket: getS3Bucket(),
        Key: key,
        Body: await readUploadBytes(file),
        ContentType: mimeType,
        CacheControl: IMMUTABLE_CACHE_CONTROL,
      }),
    );

    await db.mediaAsset.upsert({
      where: { key },
      update: { status: "READY" },
      create: {
        key,
        filename,
        mimeType,
        extension: path.extname(filename).replace(/^\./, ""),
        sizeBytes: file.size,
        bucket: process.env.S3_BUCKET ?? null,
        source: "UPLOAD",
        status: "READY",
        uploadedByUsername: session.username,
      },
    });

    return Response.json({
      url: getS3PublicUrl(key),
      sizeBytes: file.size,
      mimeType,
    });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Video upload failed. Nothing changed." },
      { status: 400 },
    );
  }
}
