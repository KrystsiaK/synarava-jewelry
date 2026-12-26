import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { createReviewFormTimingToken } from "@/lib/reviews/photo-security";
import type { WornByYouReview } from "@/lib/reviews/worn-by-you";
import { ProductReviews } from "../product-reviews";

const reviews = [
  {
    id: "review-1",
    rating: 5,
    title: "A lasting piece",
    body: "Beautifully made and thoughtfully presented.",
    authorDisplayName: "Ana",
    verificationStatus: "verified_buyer" as const,
    merchantReply: "Thank you, Ana.",
    merchantRepliedAt: "2026-09-11T12:00:00Z",
    photos: [{ id: "photo1", width: 800, height: 800 }],
  },
];

const token = createReviewFormTimingToken("test-product", Date.now() - 5_000);

describe("ProductReviews", () => {
  it("shows published reviews and a public submit form", () => {
    render(
      <ProductReviews
        productSlug="lava-ring"
        locale="en"
        formTimingToken={token}
        data={{ reviews, average: 5, count: 1 }}
      />,
    );

    expect(screen.getByRole("heading", { name: "Customer reviews" })).toBeInTheDocument();
    expect(screen.getByText("Verified buyer")).toBeInTheDocument();
    expect(screen.getByLabelText("Your name")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
    expect(screen.getByAltText("A lasting piece")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Sign in/i })).not.toBeInTheDocument();
  });

  it("shows an accessible five-star review form with photo field", () => {
    render(
      <ProductReviews
        productSlug="lava-ring"
        locale="en"
        formTimingToken={token}
        data={{ reviews: [], average: null, count: 0 }}
      />,
    );

    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Write a review" }));
    expect(screen.getByRole("radiogroup", { name: "Your rating" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "5 stars" })).toBeInTheDocument();
    expect(screen.getByLabelText("Review (optional)")).toHaveAttribute("maxlength", "2000");
    expect(screen.getByLabelText("Review (optional)")).toHaveAttribute("minlength", "3");
    expect(screen.getByLabelText(/^Photos/i)).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Submit review" })).toBeInTheDocument();
  });

  it("shows other pieces' reviews, labelled so, only while the product has none", () => {
    const otherReviews = [
      { id: "o1", rating: 5, quote: "Lovely clasp.", authorFirstName: "Marta", product: { slug: "sun-ring", title: "Sun Ring" } },
    ] as unknown as WornByYouReview[];
    const common = { productSlug: "lava-ring", locale: "en" as const, formTimingToken: token, otherReviews };
    const { rerender } = render(
      <ProductReviews {...common} data={{ reviews: [], average: null, count: 0 }} />,
    );
    expect(screen.getByRole("heading", { name: "Reviews of other Synarava pieces" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sun Ring" })).toHaveAttribute("href", "/en/products/sun-ring");

    rerender(<ProductReviews {...common} data={{ reviews, average: 5, count: 1 }} />);
    expect(screen.queryByText("Lovely clasp.")).not.toBeInTheDocument();
  });

  it("shows the original and switches to the translation and back", () => {
    const polish = {
      ...reviews[0],
      title: "",
      body: "Bardzo ładna bransoletka!",
      language: "pl",
      translation: { title: "", body: "A very pretty bracelet!" },
    };
    render(
      <ProductReviews
        productSlug="lava-ring"
        locale="en"
        formTimingToken={token}
        data={{ reviews: [polish, { ...reviews[0], id: "own", language: "en", translation: null }], average: 5, count: 2 }}
      />,
    );
    expect(screen.getByText("Bardzo ładna bransoletka!").closest("[lang]")).toHaveAttribute("lang", "pl");
    // One button: a review already in the visitor's language has nothing to switch.
    fireEvent.click(screen.getByRole("button", { name: "See translation" }));
    expect(screen.getByText("A very pretty bracelet!").closest("[lang]")).toHaveAttribute("lang", "en");
    expect(screen.getByText("Translated from Polish")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show original" }));
    expect(screen.getByText("Bardzo ładna bransoletka!")).toBeInTheDocument();
  });

  it("renders a signed-in pending draft card above published reviews", () => {
    render(
      <ProductReviews
        productSlug="lava-ring"
        locale="en"
        formTimingToken={token}
        data={{ reviews, average: 5, count: 1 }}
        viewerPendingDrafts={[
          {
            id: "pending-1",
            rating: 4,
            title: "Waiting",
            body: "Mine",
            authorName: "Ana",
            photos: [{ id: "photo-pending", width: 200, height: 200 }],
          },
        ]}
      />,
    );

    expect(screen.getByTestId("review-draft-card")).toBeInTheDocument();
    expect(screen.getByText("Pending review")).toBeInTheDocument();
    expect(screen.getByText(/Only you can see this/i)).toBeInTheDocument();
  });
});
