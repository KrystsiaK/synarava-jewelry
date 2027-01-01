import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findManyPage: vi.fn(),
  findSetting: vi.fn(),
  findAsset: vi.fn(),
  deleteAsset: vi.fn(),
  send: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    page: { findMany: mocks.findManyPage },
    siteSetting: { findUnique: mocks.findSetting },
    mediaAsset: {
      findUnique: mocks.findAsset,
      deleteMany: mocks.deleteAsset,
    },
  },
}));

vi.mock("@/lib/s3", () => ({
  getS3: () => ({ send: mocks.send }),
  getS3Bucket: () => "synarava-media",
}));

import { releaseUnusedSiteVideos } from "../release-site-videos";

const hero = "/media/uploads/videos/pageHero/hero-film.mp4";
const heroKey = "uploads/videos/pageHero/hero-film.mp4";

describe("releaseUnusedSiteVideos", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findManyPage.mockResolvedValue([]);
    mocks.findSetting.mockResolvedValue({ value: { braceletFilm: "" } });
    mocks.findAsset.mockResolvedValue({
      id: "asset-1",
      _count: {
        productPrimaryFor: 0,
        collectionHeroFor: 0,
        collectionCoverFor: 0,
        productMedia: 0,
      },
    });
    mocks.send.mockResolvedValue({});
    mocks.deleteAsset.mockResolvedValue({ count: 1 });
  });

  it("deletes the bucket object when a slot is removed", async () => {
    await releaseUnusedSiteVideos([heroKey]);

    expect(mocks.send.mock.calls[0]?.[0]?.input?.Key).toBe(heroKey);
    expect(mocks.deleteAsset).toHaveBeenCalledWith({ where: { id: "asset-1", key: heroKey } });
  });

  it("leaves the object when another page still uses it", async () => {
    mocks.findManyPage.mockResolvedValue([{ content: { heroVideo: hero } }]);

    await releaseUnusedSiteVideos([heroKey]);

    expect(mocks.send).not.toHaveBeenCalled();
    expect(mocks.deleteAsset).not.toHaveBeenCalled();
  });

  it("leaves the object when a product or collection still attaches it", async () => {
    mocks.findAsset.mockResolvedValue({
      id: "asset-1",
      _count: {
        productPrimaryFor: 0,
        collectionHeroFor: 0,
        collectionCoverFor: 0,
        productMedia: 1,
      },
    });

    await releaseUnusedSiteVideos([heroKey]);

    expect(mocks.send).not.toHaveBeenCalled();
  });

  it("reports a bucket failure after the slot is already cleared", async () => {
    mocks.send.mockRejectedValue(new Error("storage down"));

    await expect(releaseUnusedSiteVideos([heroKey])).rejects.toThrow(
      "The video was cleared on the site, but the file is still in the bucket.",
    );
  });
});
