import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  useTranslations: vi.fn(),
}));

vi.mock("@/lib/i18n/context", () => ({
  useTranslations: mocks.useTranslations,
}));

vi.mock("next/image", () => ({
  default: (props: { alt: string; src: string; width?: number; height?: number }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={props.alt} src={props.src} width={props.width} height={props.height} />
  ),
}));

import { WornByYou } from "@/components/reviews/worn-by-you";
import type { WornByYouReview } from "@/lib/reviews/worn-by-you";

const threeReviews: WornByYouReview[] = [
  {
    id: "1",
    title: "A lasting piece",
    body: "Beautifully made.",
    authorFirstName: "Ana",
    photo: { id: "photo-1", width: 800, height: 1000 },
  },
  {
    id: "2",
    title: "Daily wear",
    body: "Soft against the skin.",
    authorFirstName: "Mia",
    photo: null,
  },
  {
    id: "3",
    title: "Gifted",
    body: "Chosen with care.",
    authorFirstName: "Leo",
    photo: { id: "photo-3", width: 600, height: 800 },
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.useTranslations.mockReturnValue({
    t: (key: string, values?: Record<string, string | number>) => {
      if (key === "wornByYou.photoAlt" && values?.name) {
        return `Photo from ${values.name}`;
      }
      const copy: Record<string, string> = {
        "wornByYou.eyebrow": "Community",
        "wornByYou.title": "Worn by you",
        "wornByYou.regionLabel": "Customer photos and reviews",
      };
      return copy[key] ?? key;
    },
    locale: "en",
    plural: (key: string) => key,
  });
});

describe("WornByYou", () => {
  it("renders nothing with fewer than three reviews", () => {
    const { container } = render(<WornByYou reviews={threeReviews.slice(0, 2)} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing when reviews is null or empty", () => {
    expect(render(<WornByYou reviews={null} />).container).toBeEmptyDOMElement();
    expect(render(<WornByYou reviews={[]} />).container).toBeEmptyDOMElement();
  });

  it("renders a labelled horizontal strip with photo and text tiles", () => {
    render(<WornByYou reviews={threeReviews} />);

    const region = screen.getByRole("region", { name: "Customer photos and reviews" });
    expect(region).toHaveAttribute("data-component", "WornByYou");
    expect(screen.getByRole("heading", { name: "Worn by you" })).toBeInTheDocument();
    expect(screen.getByText("Community")).toBeInTheDocument();

    const strip = region.querySelector("[data-worn-strip]");
    expect(strip).toHaveClass("snap-x");
    expect(strip).toHaveAttribute("tabIndex", "0");

    expect(screen.getByAltText("Photo from Ana")).toHaveAttribute(
      "src",
      "/media/review-photo/photo-1",
    );
    expect(screen.getByText("Daily wear")).toBeInTheDocument();
    expect(screen.getByText("Mia")).toBeInTheDocument();
    expect(screen.queryByText(/2026|Jan|created/i)).not.toBeInTheDocument();
  });
});
