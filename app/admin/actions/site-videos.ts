"use server";

import { revalidatePath } from "next/cache";

import { releaseUnusedSiteVideos } from "@/app/admin/api/videos/release-site-videos";
import { requireAdminSession } from "@/lib/auth/admin-session";
import { db } from "@/lib/db";
import { revalidateStorefront } from "@/lib/content/revalidate-storefront";
import {
  collectSiteVideoKeys,
  getSiteVideos,
  isAllowedSiteVideoUrl,
  parseSiteVideos,
  SITE_VIDEO_SETTING_KEY,
} from "@/lib/site-videos";

export type FitFilmActionState = {
  error?: string;
  success?: string;
  braceletFilm?: string;
};

export async function saveFitFilmAction(formData: FormData): Promise<FitFilmActionState> {
  await requireAdminSession("/admin/shared");

  const remove = String(formData.get("removeBraceletFilm") ?? "").trim() === "1";
  const submitted = remove ? "" : String(formData.get("braceletFilm") ?? "").trim();
  if (!isAllowedSiteVideoUrl(submitted, "braceletFilm")) {
    return { error: "The video URL is not from this site. Nothing changed." };
  }

  const previous = await getSiteVideos();
  const next = parseSiteVideos({ braceletFilm: submitted });

  await db.siteSetting.upsert({
    where: { key: SITE_VIDEO_SETTING_KEY },
    update: { value: next },
    create: { key: SITE_VIDEO_SETTING_KEY, value: next },
  });

  const nextKeys = collectSiteVideoKeys(next);
  const releasedKeys = [...collectSiteVideoKeys(previous)].filter((key) => !nextKeys.has(key));
  try {
    await releaseUnusedSiteVideos(releasedKeys);
  } catch (error) {
    console.error("Site video cleanup failed after fit film save", {
      message: error instanceof Error ? error.message : "Unknown storage error",
    });
  }

  revalidateStorefront();
  revalidatePath("/admin/shared");
  return { success: "Fit film saved.", braceletFilm: next.braceletFilm };
}
