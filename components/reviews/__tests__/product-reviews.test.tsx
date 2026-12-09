import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { createReviewFormTimingToken } from "@/lib/reviews/photo-security";
import { ProductReviews } from "../product-reviews";

const reviews = [
  {
    id: "review-1",
    rating: 5,
    title: "A lasting piece",
    body: "Beautifully made and thoughtfully presented.",
    authorDisplayName: "Ana",
    submittedAt: "2026-09-10T12:00:00Z",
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

    expect(screen.getByRole("radiogroup", { name: "Your rating" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "5 stars" })).toBeInTheDocument();
    expect(screen.getByLabelText("Review (optional)")).toHaveAttribute("maxlength", "2000");
    expect(screen.getByLabelText("Review (optional)")).toHaveAttribute("minlength", "3");
    expect(screen.getByLabelText(/^Photos/i)).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Submit review" })).toBeInTheDocument();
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
            createdAt: "2026-12-09T12:00:00.000Z",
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
