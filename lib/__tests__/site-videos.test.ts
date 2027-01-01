import { describe, expect, it } from "vitest";

import {
  isAllowedSiteVideoUrl,
  releasedSiteVideoKeys,
  siteVideoObjectKey,
} from "@/lib/site-videos";

const hero = "/media/uploads/videos/pageHero/hero-film.mp4";
const heroKey = "uploads/videos/pageHero/hero-film.mp4";

describe("siteVideoObjectKey", () => {
  it("reads a proxied site-video URL", () => {
    expect(siteVideoObjectKey(hero)).toBe(heroKey);
  });

  it("reads a public and a path-style bucket URL", () => {
    expect(siteVideoObjectKey("https://cdn.example.com/uploads/videos/movementVideo/move.webm?v=1")).toBe(
      "uploads/videos/movementVideo/move.webm",
    );
    expect(siteVideoObjectKey("http://127.0.0.1:59000/synarava-media/uploads/videos/braceletFilm/fit.mp4")).toBe(
      "uploads/videos/braceletFilm/fit.mp4",
    );
  });

  it("rejects keys outside the site-video prefix", () => {
    expect(siteVideoObjectKey("/media/uploads/products/ring.jpg")).toBeNull();
    expect(siteVideoObjectKey("/media/uploads/videos/pageHero/../products/ring.mp4")).toBeNull();
    expect(siteVideoObjectKey("https://cdn.example.com/other/clip.mp4")).toBeNull();
    expect(siteVideoObjectKey("/media/uploads/videos/homeBeads/beads-film.mp4")).toBeNull();
  });
});

describe("isAllowedSiteVideoUrl", () => {
  it("accepts a URL for the expected slot and rejects a foreign URL", () => {
    expect(isAllowedSiteVideoUrl(hero, "pageHero")).toBe(true);
    expect(isAllowedSiteVideoUrl(hero, "braceletFilm")).toBe(false);
    expect(isAllowedSiteVideoUrl("https://evil.example/clip.mp4", "pageHero")).toBe(false);
    expect(isAllowedSiteVideoUrl("https://evil.example/uploads/videos/pageHero/a.mp4", "pageHero")).toBe(false);
    expect(isAllowedSiteVideoUrl("", "pageHero")).toBe(true);
  });

  it("accepts only the proxied path or this site's storage URL", async () => {
    const { getS3PublicUrl } = await import("@/lib/s3");
    const key = "uploads/videos/pageHero/a.mp4";
    expect(isAllowedSiteVideoUrl(`/media/${key}`, "pageHero")).toBe(true);
    expect(isAllowedSiteVideoUrl(getS3PublicUrl(key), "pageHero")).toBe(true);
    expect(isAllowedSiteVideoUrl(`https://cdn.example.com/${key}`, "pageHero")).toBe(false);
  });
});

describe("releasedSiteVideoKeys", () => {
  it("releases a cleared slot", () => {
    expect(releasedSiteVideoKeys({ pageHero: hero }, { pageHero: "" })).toEqual([heroKey]);
  });

  it("keeps a key that another slot still uses", () => {
    expect(releasedSiteVideoKeys(
      { pageHero: hero, braceletFilm: hero },
      { pageHero: "", braceletFilm: hero },
    )).toEqual([]);
  });

  it("releases the previous file when a slot is replaced", () => {
    expect(releasedSiteVideoKeys(
      { pageHero: hero },
      { pageHero: "/media/uploads/videos/pageHero/hero-next.mp4" },
    )).toEqual([heroKey]);
  });
});
