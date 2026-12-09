import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { createReviewFormTimingToken } from "@/lib/reviews/photo-security";
import { buildProductJsonLd } from "@/lib/seo/product-json-ld";
import type { ProductSummary } from "@/lib/content/catalog";
import { ProductReviews } from "../product-reviews";
import { ReviewDraftCard } from "../review-draft-card";

/**
 * Storefront review cards and JSON-LD must not expose review dates.
 * Admin list, profile, and sort-by-date stay unchanged.
 */

const token = createReviewFormTimingToken("test-product", Date.now() - 5_000);

const publishedReview = {
  id: "review-1",
  rating: 5,
  title: "A lasting piece",
  body: "Beautifully made.",
  authorDisplayName: "Ana",
  submittedAt: "2026-09-10T12:00:00Z",
  verificationStatus: "verified_buyer" as const,
  merchantReply: "",
  merchantRepliedAt: null,
};

describe("storefront review dates removed", () => {
  it("published review card has no <time> element", () => {
    const { container } = render(
      <ProductReviews
        productSlug="lava-ring"
        locale="en"
        formTimingToken={token}
        data={{ reviews: [publishedReview], average: 5, count: 1 }}
      />,
    );

    expect(container.querySelector("time")).toBeNull();
  });

  it("draft review card has no <time> element", () => {
    const { container } = render(
      <ReviewDraftCard
        draft={{
          id: "pending-1",
          rating: 4,
          title: "Waiting",
          body: "Mine",
          authorName: "Ana",
          createdAt: "2026-12-09T12:00:00.000Z",
          photos: [],
          visibility: "account",
        }}
        locale="en"
      />,
    );

    expect(container.querySelector("time")).toBeNull();
  });

  it("JSON-LD review objects omit datePublished", () => {
    const product = {
      slug: "silver-ring",
      sku: "RING-01",
      title: "Silver Ring",
      shortDescription: "A handmade silver ring.",
      description: "",
      image: "",
      commerceMedia: [],
      vendor: "Synarava",
      categoryName: "Rings",
      priceAmount: 129.5,
      currency: "EUR",
      stockOnHand: 2,
      inStock: true,
    } as ProductSummary;

    const jsonLd = buildProductJsonLd(product, "https://synarava.com", {
      average: 5,
      count: 1,
      reviews: [publishedReview],
    });

    const reviews = (jsonLd as { review?: Array<Record<string, unknown>> }).review ?? [];
    expect(reviews.length).toBeGreaterThan(0);
    for (const review of reviews) {
      expect(review).not.toHaveProperty("datePublished");
    }
    expect(JSON.stringify(jsonLd)).not.toMatch(/datePublished/);
  });
});
