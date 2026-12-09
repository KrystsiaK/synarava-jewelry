import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import type { ProductReviewActionState } from "@/app/actions/product-reviews";
import { ReviewForm } from "@/components/reviews/review-form";
import { createReviewFormTimingToken } from "@/lib/reviews/photo-security";

const token = createReviewFormTimingToken("lava-ring", Date.now() - 5_000);

function Harness({
  onSubmit,
}: {
  onSubmit: (formData: FormData) => Promise<ProductReviewActionState>;
}) {
  const [state, setState] = useState<ProductReviewActionState>({});
  const [selectedRating, setSelectedRating] = useState(0);
  const [formResetKey, setFormResetKey] = useState(0);
  const [photoResetToken, setPhotoResetToken] = useState(0);
  const [showThanks, setShowThanks] = useState(false);
  const [thanksNotice, setThanksNotice] = useState<"success" | "pendingModeration" | null>(
    null,
  );

  return (
    <ReviewForm
      productSlug="lava-ring"
      locale="en"
      state={state}
      pending={false}
      selectedRating={selectedRating}
      onSelectRating={setSelectedRating}
      formTimingToken={token}
      formResetKey={formResetKey}
      photoResetToken={photoResetToken}
      showThanks={showThanks}
      thanksNotice={thanksNotice}
      onResumeEditing={() => setShowThanks(false)}
      formAction={(formData) => {
        void onSubmit(formData).then((payload) => {
          setState(payload);
          if (payload.notice === "pendingModeration" || payload.notice === "success") {
            setSelectedRating(0);
            setFormResetKey((key) => key + 1);
            setPhotoResetToken((token) => token + 1);
            setShowThanks(true);
            setThanksNotice(
              payload.notice === "success" ? "success" : "pendingModeration",
            );
          }
        });
      }}
    />
  );
}

describe("ReviewForm reset behavior", () => {
  it("clears fields after success and keeps the thanks banner", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn(async () => ({
      notice: "pendingModeration" as const,
      reviewId: "rev_test_1",
    }));
    render(<Harness onSubmit={onSubmit} />);

    await user.click(screen.getByRole("radio", { name: "5 stars" }));
    await user.type(screen.getByLabelText("Your name"), "Ana Silva");
    await user.type(screen.getByLabelText("Email"), "ana@example.com");
    await user.type(screen.getByLabelText(/Title/), "Great");
    await user.type(screen.getByLabelText(/Review/), "abc");
    await user.click(screen.getByRole("button", { name: "Submit review" }));

    await waitFor(() => {
      expect(screen.getByTestId("review-thanks")).toBeInTheDocument();
    });
    expect(screen.getByLabelText("Your name")).toHaveValue("");
    expect(screen.getByLabelText("Email")).toHaveValue("");
    expect(screen.getByLabelText(/Title/)).toHaveValue("");
    expect(screen.getByLabelText(/Review/)).toHaveValue("");
    expect(screen.getByRole("radio", { name: "5 stars" })).not.toBeChecked();
  });

  it("does not clear fields on validation error", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn(async () => ({
      notice: "checkFields" as const,
      fieldErrors: { authorEmail: "authorEmail" },
    }));
    render(<Harness onSubmit={onSubmit} />);

    await user.click(screen.getByRole("radio", { name: "4 stars" }));
    await user.type(screen.getByLabelText("Your name"), "Ana Silva");
    await user.type(screen.getByLabelText("Email"), "ana@example.com");
    await user.type(screen.getByLabelText(/Review/), "kept");
    await user.click(screen.getByRole("button", { name: "Submit review" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });
    expect(screen.queryByTestId("review-thanks")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Your name")).toHaveValue("Ana Silva");
    expect(screen.getByLabelText(/Review/)).toHaveValue("kept");
    expect(screen.getByRole("radio", { name: "4 stars" })).toBeChecked();
  });
});
