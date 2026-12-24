import { describe, expect, it } from "vitest";

import { toProductReviewsData } from "@/lib/reviews/map-public";
import {
  WORN_BY_YOU_MAX_ROWS,
  pickBestReviews,
  toWornByYouReviews,
} from "@/lib/reviews/worn-by-you";

const products = [{ id: "p1", slug: "gala", title: "Gala", image: "/gala.jpg" }];

function publishedRow(
  id: string,
  overrides: Partial<{
    rating: number;
    body: string;
    authorName: string;
    status: "PUBLISHED" | "PENDING" | "HIDDEN";
    translations: Array<{ locale: string; title: string; body: string }>;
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
    translations: overrides.translations,
  };
}

function build(rows: ReturnType<typeof publishedRow>[], locale?: string, productId = "p1") {
  return {
    ...toProductReviewsData(rows, locale),
    productIds: Object.fromEntries(rows.map((row) => [row.id, productId])),
  };
}

const three = () => [publishedRow("1"), publishedRow("2"), publishedRow("3")];

describe("toWornByYouReviews", () => {
  it("returns null below three reviews", () => {
    expect(toWornByYouReviews(build(three().slice(0, 2)), products)).toBeNull();
  });

  it("joins the product and keeps first names only", () => {
    const items = toWornByYouReviews(build(three()), products);
    expect(items?.[0]).toEqual({
      id: "1",
      quote: "Body 1",
      authorFirstName: "Ana",
      rating: 5,
      product: { slug: "gala", title: "Gala", image: "/gala.jpg" },
    });
    expect(JSON.stringify(items)).not.toMatch(/authorEmail|@|S\./);
  });

  it("drops reviews of products that are not listed", () => {
    expect(toWornByYouReviews(build(three(), undefined, "hidden"), products)).toBeNull();
  });

  it("never includes unpublished reviews and caps the rows", () => {
    const rows = [
      ...Array.from({ length: 8 }, (_, index) => publishedRow(`pub-${index}`)),
      publishedRow("pending", { status: "PENDING", body: "Secret pending" }),
      publishedRow("hidden", { status: "HIDDEN", body: "Secret hidden" }),
    ];
    const items = toWornByYouReviews(build(rows), products);
    expect(items).toHaveLength(WORN_BY_YOU_MAX_ROWS);
    expect(JSON.stringify(items)).not.toMatch(/Secret/);
  });

  it("uses the localized body", () => {
    const rows = three();
    rows[0] = publishedRow("1", {
      translations: [{ locale: "pt", title: "Adorei", body: "Trabalho belo." }],
    });
    expect(toWornByYouReviews(build(rows, "pt"), products)?.[0]?.quote).toBe("Trabalho belo.");
  });
});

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
  });

  it("still shows a single review and handles none", () => {
    expect(pickBestReviews(build([publishedRow("1")]), products)).toHaveLength(1);
    expect(pickBestReviews(null, products)).toEqual([]);
  });
});
