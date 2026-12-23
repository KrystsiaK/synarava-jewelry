import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  useTranslations: vi.fn(),
}));

vi.mock("@/lib/i18n/context", () => ({
  useTranslations: mocks.useTranslations,
}));

vi.mock("next/image", () => ({
  default: (props: { alt: string; src: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={props.alt} src={props.src} />
  ),
}));

import { WornByYou } from "@/components/reviews/worn-by-you";
import type { WornByYouReview } from "@/lib/reviews/worn-by-you";

const product = { slug: "gala-bracelet", title: "Gala Bracelet", image: "/gala.jpg" };
const threeReviews: WornByYouReview[] = [
  { id: "1", quote: "Beautifully made.", authorFirstName: "Ana", rating: 5, product },
  { id: "2", quote: "Soft against the skin.", authorFirstName: "Mia", rating: 4, product },
  { id: "3", quote: "Chosen with care.", authorFirstName: "Leo", rating: 5, product },
];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.useTranslations.mockReturnValue({
    t: (key: string, values?: Record<string, string | number>) =>
      key === "wornByYou.rating" ? `${values?.rating} stars` : key,
    locale: "en",
    plural: (key: string) => key,
  });
});

describe("WornByYou", () => {
  it("renders nothing below three reviews", () => {
    const { container } = render(<WornByYou reviews={threeReviews.slice(0, 2)} />);
    expect(container).toBeEmptyDOMElement();
    expect(render(<WornByYou reviews={null} />).container).toBeEmptyDOMElement();
  });

  it("renders one postcard per review, linking to the product", () => {
    const { container } = render(<WornByYou reviews={threeReviews} />);
    expect(container.querySelectorAll("ul > li")).toHaveLength(3);
    expect(screen.getByText("Ana")).toBeInTheDocument();
    expect(screen.getByText("Beautifully made.").closest("a")).toHaveAttribute(
      "href",
      "/en/products/gala-bracelet",
    );
    expect(screen.getByRole("img", { name: "4 stars" })).toBeInTheDocument();
  });

  it("shows only product images, never customer photos", () => {
    const { container } = render(<WornByYou reviews={threeReviews} />);
    const sources = [...container.querySelectorAll("img")].map((img) => img.getAttribute("src"));
    expect(sources).toEqual(["/gala.jpg", "/gala.jpg", "/gala.jpg"]);
  });
});
