import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    productReview: {
      findMany: mocks.findMany,
    },
  },
}));

import { listPublishedStorefrontReviews } from "@/lib/reviews/queries";

describe("listPublishedStorefrontReviews", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns only PUBLISHED reviews that can be read in the visitor's language", async () => {
    mocks.findMany.mockResolvedValue([
      {
        id: "1",
        productId: "p1",
        rating: 5,
        title: "Loved it",
        body: "Beautiful work.",
        authorName: "Ana S.",
        status: "PUBLISHED",
        verifiedPurchase: true,
        createdAt: new Date("2026-11-15T12:00:00Z"),
        locale: "en",
        localeConfirmed: false,
        translations: [{ locale: "pt", title: "Adorei", body: "Trabalho belo." }],
        photos: [{ id: "photo-1", width: 800, height: 1000 }],
      },
      {
        id: "2",
        rating: 4,
        title: "Daily",
        body: "Soft.",
        authorName: "Mia",
        status: "PUBLISHED",
        verifiedPurchase: false,
        createdAt: new Date("2026-11-14T12:00:00Z"),
        locale: "en",
        localeConfirmed: false,
        translations: [],
        photos: [],
      },
      {
        id: "3",
        rating: 5,
        title: "Gift",
        body: "Perfect.",
        authorName: "Leo K.",
        status: "PUBLISHED",
        verifiedPurchase: true,
        createdAt: new Date("2026-11-13T12:00:00Z"),
        locale: "en",
        localeConfirmed: false,
        translations: [],
        photos: [],
      },
    ]);

    const data = await listPublishedStorefrontReviews("pt");

    expect(mocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: "PUBLISHED" },
        orderBy: { createdAt: "desc" },
      }),
    );
    // 2 and 3 were never translated into Portuguese: English must not reach that page.
    expect(data.reviews.map((review) => review.title)).toEqual(["Adorei"]);
    expect(data.productIds).toEqual({ "1": "p1" });
    expect(JSON.stringify(data)).not.toMatch(/authorEmail/i);
  });
});
