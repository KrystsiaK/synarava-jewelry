import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { AdminUnsavedBar } from "../admin-unsaved-bar";

describe("AdminUnsavedBar", () => {
  it("renders the label and both actions", async () => {
    const onDiscard = vi.fn();
    const onSave = vi.fn();
    const user = userEvent.setup();
    render(
      <AdminUnsavedBar
        label="Unsaved: PT, RU"
        discardLabel="Discard"
        saveLabel="Save"
        onDiscard={onDiscard}
        onSave={onSave}
      />,
    );

    expect(screen.getByText("Unsaved: PT, RU")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Discard" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onDiscard).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it("uses the secondary save variant and shows an error", () => {
    render(
      <AdminUnsavedBar
        label="2 unsaved"
        discardLabel="Discard all"
        saveLabel="Save all"
        saveVariant="secondary"
        error="Could not save the review."
        onDiscard={() => {}}
        onSave={() => {}}
      />,
    );

    expect(screen.getByRole("button", { name: "Save all" })).toHaveAttribute(
      "data-variant",
      "secondary",
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Could not save the review.");
  });

  it("disables both actions while pending", () => {
    render(
      <AdminUnsavedBar
        label="1 unsaved"
        discardLabel="Discard all"
        saveLabel="Save all"
        pending
        onDiscard={() => {}}
        onSave={() => {}}
      />,
    );

    expect(screen.getByRole("button", { name: "Discard all" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Save all" })).toBeDisabled();
  });
});
