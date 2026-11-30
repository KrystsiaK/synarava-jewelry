import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/image", () => ({
  default: (props: { alt: string; src: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={props.alt} src={props.src} />
  ),
}));

import { AdminMediaTiles } from "@/components/admin/shared/admin-media-tiles";

describe("AdminMediaTiles", () => {
  it("keeps Add photo tile when empty with hint beside the tile (no gap below)", () => {
    render(
      <AdminMediaTiles
        items={[]}
        onAdd={vi.fn()}
        emptyHint="No photos: the site shows both products side by side."
      />,
    );

    const root = document.querySelector('[data-component="AdminMediaTiles"]');
    expect(root).toHaveAttribute("data-empty", "true");
    const hint = document.querySelector('[data-empty-hint="beside"]');
    expect(hint).toBeTruthy();
    expect(hint).toHaveTextContent(/no photos: the site shows both products/i);
    expect(screen.getByText(/add photo/i)).toBeInTheDocument();
    expect(root?.querySelector("ul")).toBeNull();
  });

  it("renders move/remove controls with aria-labels under each photo", () => {
    render(
      <AdminMediaTiles
        items={[
          { id: "a", url: "/a.jpg" },
          { id: "b", url: "/b.jpg" },
        ]}
        onAdd={vi.fn()}
        onMove={vi.fn()}
        onRemove={vi.fn()}
      />,
    );

    expect(screen.getAllByRole("button", { name: "Move left" })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "Move right" })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "Remove photo" })).toHaveLength(2);
  });
});
