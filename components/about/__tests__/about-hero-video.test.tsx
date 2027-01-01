import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/image", () => ({
  default: ({ alt, src }: { alt: string; src: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={alt} src={src} />
  ),
}));

import { AboutPage } from "@/components/about/about-page";

const base = {
  title: "About",
  excerpt: "Studio",
  eyebrow: "House",
  ctaHref: "/shop",
  ctaLabel: "Shop",
  secondaryBody: "Copy",
  quote: "Movement headline",
};

describe("About storefront video", () => {
  it("plays the hero video with the photo as poster", () => {
    const { container } = render(
      <AboutPage
        {...base}
        heroVideoSrc="/media/uploads/videos/pageHero/about.mp4"
        heroImage="/media/uploads/pages/about.webp"
        heroImageAlt="About hero"
      />,
    );

    const video = container.querySelector(".about-hero video");
    expect(video).toHaveAttribute("src", "/media/uploads/videos/pageHero/about.mp4");
    expect(video).toHaveAttribute("poster", "/media/uploads/pages/about.webp");
  });

  it("shows the photo when there is no video", () => {
    render(
      <AboutPage
        {...base}
        heroImage="/media/uploads/pages/about.webp"
        heroImageAlt="About hero"
      />,
    );

    expect(screen.getByRole("img", { name: "About hero" })).toHaveAttribute(
      "src",
      "/media/uploads/pages/about.webp",
    );
    expect(document.querySelector(".about-hero video")).toBeNull();
  });

  it("renders neither video nor photo when both are empty", () => {
    const { container } = render(<AboutPage {...base} />);

    expect(container.querySelector(".about-hero video")).toBeNull();
    expect(container.querySelector(".about-hero img")).toBeNull();
  });

  it("hides the movement section without a video", () => {
    const { container } = render(<AboutPage {...base} />);
    expect(container.querySelector('[data-component="MovementStory"]')).toBeNull();
  });
});
