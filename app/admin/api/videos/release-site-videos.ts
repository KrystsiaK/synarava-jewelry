import { DeleteObjectCommand } from "@aws-sdk/client-s3";

import { db } from "@/lib/db";
import { getS3, getS3Bucket } from "@/lib/s3";
import {
  collectSiteVideoKeys,
  getSiteVideos,
  SITE_VIDEO_SETTING_KEY,
} from "@/lib/site-videos";

async function keysStillInUse() {
  const [pages, videos] = await Promise.all([
    db.page.findMany({ select: { content: true } }),
    db.siteSetting.findUnique({
      where: { key: SITE_VIDEO_SETTING_KEY },
      select: { value: true },
    }),
  ]);

  const used = collectSiteVideoKeys(videos?.value ?? (await getSiteVideos()));
  for (const page of pages) {
    for (const key of collectSiteVideoKeys(page.content)) used.add(key);
  }
  return used;
}

/** Delete bucket objects only after the owning save succeeded, and only if unused. */
export async function releaseUnusedSiteVideos(keys: readonly string[]) {
  if (keys.length === 0) return;

  const stillUsed = await keysStillInUse();
  const failures: string[] = [];

  for (const key of keys) {
    if (stillUsed.has(key)) continue;

    try {
      const asset = await db.mediaAsset.findUnique({
        where: { key },
        select: {
          id: true,
          _count: {
            select: {
              productPrimaryFor: true,
              collectionHeroFor: true,
              collectionCoverFor: true,
              productMedia: true,
            },
          },
        },
      });
      const stillAttached = asset
        ? Object.values(asset._count).some((count) => count > 0)
        : false;
      if (stillAttached) continue;

      await getS3().send(new DeleteObjectCommand({ Bucket: getS3Bucket(), Key: key }));
      if (asset) {
        await db.mediaAsset.deleteMany({ where: { id: asset.id, key } });
      }
    } catch (error) {
      failures.push(key);
      console.error("Site video storage cleanup failed", {
        key,
        message: error instanceof Error ? error.message : "Unknown storage error",
      });
    }
  }

  if (failures.length > 0) {
    throw new Error("The video was cleared on the site, but the file is still in the bucket.");
  }
}
