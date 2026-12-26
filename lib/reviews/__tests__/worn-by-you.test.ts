import { describe, expect, it } from "vitest";

import { toProductReviewsData } from "@/lib/reviews/map-public";
import {
  pickBestReviews,
} from "@/lib/reviews/worn-by-you";

const products = [{ id: "p1", slug: "gala", title: "Gala", image: "/gala.jpg" }];

function publishedRow(
  id: string,
  overrides: Partial<{
    rating: number;
    body: string;
    authorName: string;
    status: "PUBLISHED" | "PENDING" | "HIDDEN";
  }> = {},
) {
  return {
    id,
    rating: overrides.rating ?? 5,
    title: overrides.body === "" ? "" : `Title ${id}`,
    body: overrides.body ?? `Body ${id}`,
    authorName: overrides.authorName ?? "Ana S.",
    status: overrides.status ?? ("PUBLISHED" as const),
    verifiedPurchase: true,
    createdAt: new Date("2026-11-15T12:00:00Z"),
    locale: "en",
    localeConfirmed: false,
  };
}

function build(rows: ReturnType<typeof publishedRow>[]) {
  return {
    ...toProductReviewsData(rows),
    productIds: Object.fromEntries(rows.map((row) => [row.id, "p1"])),
  };
}

describe("pickBestReviews", () => {
  it("takes the three best, one per sender, and skips empty or unlisted ones", () => {
    const rows = [
      publishedRow("empty", { authorName: "Zoe", body: "" }),
      publishedRow("low", { authorName: "Leo", rating: 3, body: "A long and detailed text about it." }),
      publishedRow("short", { authorName: "Tatyana K.", body: "Fast." }),
      publishedRow("long", { authorName: "tatyana", body: "Light on the wrist, I like it." }),
      publishedRow("mia", { authorName: "Mia", body: "Soft and warm." }),
      publishedRow("four", { authorName: "Ana", rating: 4, body: "Nice." }),
      publishedRow("unlisted", { authorName: "Bob", body: "The most detailed text of them all, by far." }),
    ];
    const data = build(rows);
    data.productIds.unlisted = "hidden";
    expect(pickBestReviews(data, products).map((review) => review.id)).toEqual(["long", "mia", "four"]);
    // About shows up to five, still one per sender.
    expect(pickBestReviews(data, products, 5).map((review) => review.id)).toEqual(["long", "mia", "four", "low"]);
  });

  it("joins the product, keeps first names only and never shows unpublished reviews", () => {
    const items = pickBestReviews(
      build([
        publishedRow("1"),
        publishedRow("pending", { authorName: "Kim", status: "PENDING" }),
        publishedRow("hidden", { authorName: "Lou", status: "HIDDEN" }),
      ]),
      products,
    );
    expect(items).toEqual([{
      id: "1",
      quote: "Body 1",
      authorFirstName: "Ana",
      rating: 5,
      product: { slug: "gala", title: "Gala", image: "/gala.jpg" },
    }]);
  });

  it("still shows a single review and handles none", () => {
    expect(pickBestReviews(build([publishedRow("1")]), products)).toHaveLength(1);
    expect(pickBestReviews(null, products)).toEqual([]);
  });
});
