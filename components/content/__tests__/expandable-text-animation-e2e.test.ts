import { describe, expect, it } from "vitest";

import { assertHeightAnimation } from "@/e2e/expandable-text-animation-expectations";

describe("expandable text Playwright frame assertions", () => {
  it("fails on 52ba4272-style instant height jump samples", () => {
    const samples = Array.from({ length: 12 }, (_, i) => ({
      clipHeight: i === 0 ? 72 : 148,
      gap: 8,
      inlineHeight: `${i === 0 ? 72 : 148}px`,
    }));

    expect(() => assertHeightAnimation(samples, "expand")).toThrow(
      /distinct clip heights/i,
    );
  });

  it("passes on smooth monotonic height samples", () => {
    const samples = Array.from({ length: 12 }, (_, i) => {
      const height = 72 + ((148 - 72) * i) / 11;
      return { clipHeight: height, gap: 8, inlineHeight: `${height}px` };
    });

    expect(() => assertHeightAnimation(samples, "expand")).not.toThrow();
  });
});