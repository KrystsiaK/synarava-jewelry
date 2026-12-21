import { describe, expect, it } from "vitest";

import { toProductReviewsData } from "@/lib/reviews/map-public";
import {
  WORN_BY_YOU_MIN_REVIEWS,
  toWornByYouReviews,
} from "@/lib/reviews/worn-by-you";
import type { ProductReviewsData } from "@/lib/reviews/public";

function publishedRow(
  id: string,
  overrides: Partial<{
    title: string;
    body: string;
    authorName: string;
    status: "PUBLISHED" | "PENDING" | "HIDDEN";
    photos: Array<{ id: string; width: number; height: number }>;
    translations: Array<{ locale: string; title: string; body: string }>;
  }> = {},
) {
  return {
    id,
    rating: 5,
    title: overrides.title ?? `Title ${id}`,
    body: overrides.body ?? `Body ${id}`,
    authorName: overrides.authorName ?? "Ana S.",
    status: overrides.status ?? ("PUBLISHED" as const),
    verifiedPurchase: true,
    createdAt: new Date("2026-11-15T12:00:00Z"),
    locale: "en",
    photos: overrides.photos,
    translations: overrides.translations,
  };
}

describe("toWornByYouReviews", () => {
  it(`returns null when fewer than ${WORN_BY_YOU_MIN_REVIEWS} published reviews`, () => {
    const data = toProductReviewsData([
      publishedRow("1"),
      publishedRow("2"),
    ]);
    expect(data.reviews).toHaveLength(2);
    expect(toWornByYouReviews(data)).toBeNull();
  });

  it("returns strip items when at least three published reviews exist", () => {
    const data = toProductReviewsData([
      publishedRow("1", {
        photos: [{ id: "photo-1", width: 800, height: 1000 }],
      }),
      publishedRow("2", { authorName: "Mia" }),
      publishedRow("3", { authorName: "Leo K." }),
    ]);
    const items = toWornByYouReviews(data);
    expect(items).toHaveLength(3);
    expect(items?.[0]).toMatchObject({
      id: "1",
      authorFirstName: "Ana",
      photo: { id: "photo-1", width: 800, height: 1000 },
    });
    expect(items?.[1]).toMatchObject({
      id: "2",
      authorFirstName: "Mia",
      photo: null,
    });
    expect(items?.[2]?.authorFirstName).toBe("Leo");
  });

  it("never includes unpublished reviews (PENDING/HIDDEN/etc.)", () => {
    const data = toProductReviewsData([
      publishedRow("pub-1"),
      publishedRow("pub-2"),
      publishedRow("pub-3"),
      publishedRow("pending", { status: "PENDING", title: "Secret pending" }),
      publishedRow("hidden", { status: "HIDDEN", title: "Secret hidden" }),
    ]);
    const items = toWornByYouReviews(data);
    expect(items).toHaveLength(3);
    expect(items?.map((item) => item.id)).toEqual(["pub-1", "pub-2", "pub-3"]);
    expect(JSON.stringify(items)).not.toMatch(/Secret/);
  });

  it("omits emails and last names from strip payload", () => {
    const data: ProductReviewsData = {
      average: 5,
      count: 3,
      reviews: [
        {
          id: "1",
          rating: 5,
          title: "Loved it",
          body: "Beautiful.",
          authorDisplayName: "Ana S.",
          verificationStatus: "verified_buyer",
          merchantReply: "",
          merchantRepliedAt: null,
          photos: [],
        },
        {
          id: "2",
          rating: 5,
          title: "Daily wear",
          body: "Soft.",
          authorDisplayName: "Mia",
          verificationStatus: "unverified",
          merchantReply: "",
          merchantRepliedAt: null,
        },
        {
          id: "3",
          rating: 4,
          title: "Gift",
          body: "Perfect.",
          authorDisplayName: "Leo K.",
          verificationStatus: "verified_buyer",
          merchantReply: "",
          merchantRepliedAt: null,
          photos: [{ id: "p3", width: 400, height: 500 }],
        },
      ],
    };
    const items = toWornByYouReviews(data);
    expect(items?.map((item) => item.authorFirstName)).toEqual(["Ana", "Mia", "Leo"]);
    expect(JSON.stringify(items)).not.toMatch(/authorEmail|@|S\.|K\./);
  });

  it("passes localized title/body from resolveReviewPublicCopy path", () => {
    const data = toProductReviewsData(
      [
        publishedRow("1", {
          title: "Loved it",
          body: "Beautiful work.",
          translations: [{ locale: "pt", title: "Adorei", body: "Trabalho belo." }],
        }),
        publishedRow("2"),
        publishedRow("3"),
      ],
      "pt",
    );
    const items = toWornByYouReviews(data);
    expect(items?.[0]?.title).toBe("Adorei");
    expect(items?.[0]?.body).toBe("Trabalho belo.");
  });
});
