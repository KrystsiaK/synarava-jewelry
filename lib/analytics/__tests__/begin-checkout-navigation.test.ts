import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createPrivacyConsent,
  PRIVACY_CONSENT_COOKIE,
  serializePrivacyConsent,
} from "@/lib/privacy/consent";

const mocks = vi.hoisted(() => ({
  trackCommerceEvent: vi.fn(),
  metaInitiateCheckoutHoldMs: vi.fn(() => 0),
}));

vi.mock("@/lib/analytics/commerce", async () => {
  const actual = await vi.importActual<typeof import("@/lib/analytics/commerce")>(
    "@/lib/analytics/commerce",
  );
  return {
    ...actual,
    trackCommerceEvent: mocks.trackCommerceEvent,
  };
});

vi.mock("@/lib/telemetry/client", () => ({
  metaInitiateCheckoutHoldMs: mocks.metaInitiateCheckoutHoldMs,
}));

import { handleBeginCheckoutNavigation } from "../begin-checkout-navigation";

describe("handleBeginCheckoutNavigation", () => {
  beforeEach(() => {
    mocks.trackCommerceEvent.mockClear();
    mocks.metaInitiateCheckoutHoldMs.mockReset();
    mocks.metaInitiateCheckoutHoldMs.mockReturnValue(0);
    document.cookie = `${PRIVACY_CONSENT_COOKIE}=; Path=/; Max-Age=0`;
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("tracks begin_checkout and does not delay when hold is 0", () => {
    const preventDefault = vi.fn();
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });

    const anchor = document.createElement("a");
    anchor.href = "https://shop.example/checkout";
    handleBeginCheckoutNavigation(
      { preventDefault, currentTarget: anchor },
      { currency: "EUR", value: 10, items: [{ item_id: "a" }] },
      { source: "cart_summary" },
    );

    expect(mocks.trackCommerceEvent).toHaveBeenCalledWith("begin_checkout", {
      ecommerce: { currency: "EUR", value: 10, items: [{ item_id: "a" }] },
      metadata: { source: "cart_summary" },
    });
    expect(preventDefault).not.toHaveBeenCalled();
    expect(assign).not.toHaveBeenCalled();
  });

  it("prevents default and delays navigation at most 300ms when hold applies", () => {
    mocks.metaInitiateCheckoutHoldMs.mockReturnValue(300);
    const preventDefault = vi.fn();
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });

    document.cookie = `${PRIVACY_CONSENT_COOKIE}=${serializePrivacyConsent(createPrivacyConsent({
      preferences: false,
      analytics: false,
      marketing: true,
    }))}; Path=/`;

    const anchor = document.createElement("a");
    anchor.href = "https://shop.example/checkout";
    handleBeginCheckoutNavigation(
      { preventDefault, currentTarget: anchor },
      { currency: "EUR", value: 10, items: [{ item_id: "a" }] },
    );

    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(assign).not.toHaveBeenCalled();
    vi.advanceTimersByTime(299);
    expect(assign).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(assign).toHaveBeenCalledWith("https://shop.example/checkout");
  });
});
