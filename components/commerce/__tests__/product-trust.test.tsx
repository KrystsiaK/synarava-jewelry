import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ProductTrust, steelFacts } from "@/components/commerce/product-trust";
import type { ProductSummary } from "@/lib/content/catalog";

const facts = (values: Record<string, string>) =>
  Object.entries(values).map(([key, textValue]) => ({ key, textValue })) as ProductSummary["characteristics"];
const piece = (values: Record<string, string>) =>
  ({ characteristics: facts(values) }) as ProductSummary;

describe("ProductTrust", () => {
  it("reads steel grades and karat from the product, or claims nothing", () => {
    expect(
      steelFacts(facts({ metal: "304 and 316L stainless steel", material: "Steel 316L", plating: "18K gold PVD" })),
    ).toEqual({ grade: "304/316L", karat: "18K" });
    expect(steelFacts(facts({ plating: "позолота 24 К" })).karat).toBe("24K");
    expect(steelFacts(facts({ material: "100% cotton thread" }))).toEqual({ grade: null, karat: null });
  });

  it("promises free shipping only as Shopify charges it, naming no country", () => {
    const product = piece({ metal: "304L stainless steel" });
    const { rerender, container } = render(
      <ProductTrust product={product} freeShippingMinimum={{ amount: "0.01", currencyCode: "EUR" }} />,
    );
    expect(screen.getByText("Free shipping")).toBeInTheDocument();
    expect(container).not.toHaveTextContent(/Portugal|Spain|guarantee|warranty|Orders from/i);

    rerender(<ProductTrust product={product} freeShippingMinimum={{ amount: "49.00", currencyCode: "EUR" }} />);
    expect(screen.getByText(/^Orders from .*49/)).toBeInTheDocument();
    expect(container).not.toHaveTextContent(/Portugal/);

    rerender(<ProductTrust product={product} freeShippingMinimum={null} />);
    expect(screen.queryByText("Free shipping")).not.toBeInTheDocument();
  });

  it("hides the steel fact when the piece is not steel", () => {
    render(<ProductTrust product={piece({ material: "Cotton" })} freeShippingMinimum={null} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });
});
