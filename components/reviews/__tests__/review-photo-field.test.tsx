import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { ReviewPhotoField } from "@/components/reviews/review-photo-field";

function jpegFile(name: string, size = 120): File {
  return new File([new Uint8Array(size)], name, { type: "image/jpeg" });
}

describe("ReviewPhotoField", () => {
  it("hides consent until a photo is selected, then requires it", async () => {
    const user = userEvent.setup();
    render(<ReviewPhotoField />);

    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();

    const picker = screen.getByLabelText(/^Photos/i);
    await user.upload(picker, jpegFile("one.jpg"));

    await waitFor(() => {
      expect(screen.getByTestId("review-photo-count")).toHaveTextContent("1/3");
    });
    const consent = screen.getByRole("checkbox");
    expect(consent).toBeRequired();
    expect(consent).toHaveAttribute("name", "photosConsent");
  });

  it("keeps counter, previews and onFilesChange aligned after remove and re-add", async () => {
    const user = userEvent.setup();
    let latest: File[] = [];
    render(
      <ReviewPhotoField
        onFilesChange={(files) => {
          latest = files;
        }}
      />,
    );
    const picker = () => screen.getByLabelText(/^Photos/i);

    await user.upload(picker(), [jpegFile("a.jpg"), jpegFile("b.jpg")]);
    await waitFor(() => expect(screen.getByTestId("review-photo-count")).toHaveTextContent("2/3"));
    expect(latest.map((f) => f.name)).toEqual(["a.jpg", "b.jpg"]);

    await user.upload(picker(), jpegFile("c.jpg"));
    await waitFor(() => expect(screen.getByTestId("review-photo-count")).toHaveTextContent("3/3"));
    expect(screen.getByTestId("review-photo-previews").querySelectorAll("img")).toHaveLength(3);

    await user.click(screen.getByRole("button", { name: /Remove photo 2/i }));
    await waitFor(() => expect(screen.getByTestId("review-photo-count")).toHaveTextContent("2/3"));
    expect(latest.map((f) => f.name)).toEqual(["a.jpg", "c.jpg"]);

    await user.upload(picker(), jpegFile("d.jpg"));
    await waitFor(() => expect(screen.getByTestId("review-photo-count")).toHaveTextContent("3/3"));
    expect(latest.map((f) => f.name)).toEqual(["a.jpg", "c.jpg", "d.jpg"]);
    expect(screen.getByTestId("review-photo-previews").querySelectorAll("img")).toHaveLength(3);

    await user.upload(picker(), jpegFile("e.jpg"));
    await waitFor(() => {
      expect(screen.getByText(/up to 3 photos/i)).toBeInTheDocument();
    });
    expect(screen.getByTestId("review-photo-count")).toHaveTextContent("3/3");
    expect(latest).toHaveLength(3);
  });
});
