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

  it("queries only PUBLISHED reviews and maps through toProductReviewsData", async () => {
    mocks.findMany.mockResolvedValue([
      {
        id: "1",
        rating: 5,
        title: "Loved it",
        body: "Beautiful work.",
        authorName: "Ana S.",
        status: "PUBLISHED",
        verifiedPurchase: true,
        createdAt: new Date("2026-11-15T12:00:00Z"),
        locale: "en",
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
    expect(data.reviews).toHaveLength(3);
    expect(data.reviews[0]?.title).toBe("Adorei");
    expect(JSON.stringify(data)).not.toMatch(/authorEmail/i);
  });
});
