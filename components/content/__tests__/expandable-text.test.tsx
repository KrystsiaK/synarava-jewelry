import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { ExpandableText } from "@/components/content/expandable-text";

describe("ExpandableText", () => {
  it("reveals the complete product story from a truncated hero summary", async () => {
    const user = userEvent.setup();
    const summary =
      "Swarovski Crystal Pearl Necklace combines luminous white pearls with refined gold-tone details…";
    const description = `${summary.slice(0, -1)} while remaining light and balanced enough for everyday wear.`;

    render(<ExpandableText summary={summary} description={description} />);

    const toggle = screen.getByRole("button", { name: "Read full story" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText(summary)).toBeInTheDocument();
    expect(screen.queryByText(description)).not.toBeInTheDocument();

    await user.click(toggle);

    expect(screen.getByText(description)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show less" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("keeps a complete short description free of disclosure controls", () => {
    const description = "A concise product description.";

    render(
      <ExpandableText summary={description} description={description} />,
    );

    expect(screen.getByText(description)).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("exposes a stable clip wrapper for layout tests", () => {
    const summary = "Short teaser…";
    const description = "Short teaser with a longer paragraph for everyday wear.";

    const { container } = render(
      <ExpandableText summary={summary} description={description} />,
    );
    expect(container.querySelector('[data-component="ExpandableText"]')).toBeTruthy();
    expect(container.querySelector('[data-expandable-text-clip="true"]')).toBeTruthy();
  });

  it("marks client readiness after mount for e2e hydration gates", async () => {
    const summary = "Short teaser…";
    const description = "Short teaser with a longer paragraph for everyday wear.";
    const { container } = render(
      <ExpandableText summary={summary} description={description} />,
    );
    const root = container.querySelector('[data-component="ExpandableText"]');
    await screen.findByRole("button", { name: "Read full story" });
    expect(root).toHaveAttribute("data-expandable-text-ready", "true");
  });
});