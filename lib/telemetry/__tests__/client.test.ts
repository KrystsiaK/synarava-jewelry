import { beforeEach, describe, expect, it, vi } from "vitest";

import { COMMERCE_EVENT_NAME } from "@/lib/analytics/commerce";
import {
  initializeClientTelemetry,
  publishClientTelemetry,
} from "../client";
import {
  createPrivacyConsent,
  PRIVACY_CONSENT_COOKIE,
  serializePrivacyConsent,
} from "@/lib/privacy/consent";

type TestWindow = Window & {
  dataLayer?: Array<Record<string, unknown>>;
  __synaravaTelemetryInitialized?: boolean;
  clarity?: ReturnType<typeof vi.fn>;
};

describe("client telemetry", () => {
  beforeEach(() => {
    const target = window as TestWindow;
    target.dataLayer = [];
    target.__synaravaTelemetryInitialized = false;
    delete target.clarity;
    document.cookie = `${PRIVACY_CONSENT_COOKIE}=; Path=/; Max-Age=0`;
  });

  function allowAnalytics() {
    document.cookie = `${PRIVACY_CONSENT_COOKIE}=${serializePrivacyConsent(createPrivacyConsent({
      preferences: false,
      analytics: true,
      marketing: false,
    }))}; Path=/`;
  }

  it("forwards commerce events without unsafe or undefined properties", () => {
    allowAnalytics();
    initializeClientTelemetry();

    window.dispatchEvent(new CustomEvent(COMMERCE_EVENT_NAME, {
      detail: {
        event: "add_to_cart",
        schemaVersion: 1,
        properties: {
          ecommerce: {
            currency: "EUR",
            value: 120,
            items: [{
              item_id: "RING-1",
              item_name: "Silver ring",
              price: 120,
              quantity: 1,
              email: "must-not-leave@example.com",
            }],
          },
          metadata: {
            productSlug: "silver-ring",
            cartId: "gid://shopify/Cart/secret?key=secret",
            optional: undefined,
          },
        },
      },
    }));

    expect((window as TestWindow).dataLayer).toEqual([
      { ecommerce: null },
      {
        event: "add_to_cart",
        ecommerce: {
          currency: "EUR",
          value: 120,
          items: [{
            item_id: "RING-1",
            item_name: "Silver ring",
            price: 120,
            quantity: 1,
          }],
        },
        synarava: {
          schemaVersion: 1,
          productSlug: "silver-ring",
        },
      },
    ]);
  });

  it("initializes global listeners only once", () => {
    allowAnalytics();
    initializeClientTelemetry();
    initializeClientTelemetry();

    publishClientTelemetry("navigation_start", {
      path: "/products/silver-ring",
      navigationType: "push",
    });

    expect((window as TestWindow).dataLayer).toHaveLength(1);
  });

  function allowMarketing() {
    document.cookie = `${PRIVACY_CONSENT_COOKIE}=${serializePrivacyConsent(createPrivacyConsent({
      preferences: false,
      analytics: false,
      marketing: true,
    }))}; Path=/`;
  }

  function dispatchAddToCart(items: Array<Record<string, unknown>>) {
    window.dispatchEvent(new CustomEvent(COMMERCE_EVENT_NAME, {
      detail: {
        event: "add_to_cart",
        schemaVersion: 1,
        properties: {
          ecommerce: {
            currency: "EUR",
            value: 120,
            items,
          },
        },
      },
    }));
  }

  it("sends Meta standard events only with marketing consent", () => {
    const fbq = vi.fn();
    window.fbq = fbq;
    initializeClientTelemetry();
    const catalogItem = {
      item_id: "RING-1",
      shopify_product_id: "7012345",
      shopify_variant_id: "40123456789",
    };

    allowAnalytics();
    dispatchAddToCart([catalogItem]);
    expect(fbq).not.toHaveBeenCalled();

    allowMarketing();
    dispatchAddToCart([catalogItem]);
    expect(fbq).toHaveBeenCalledTimes(1);
    expect(fbq.mock.calls[0][0]).toBe("track");
    expect(fbq.mock.calls[0][1]).toBe("AddToCart");
    expect(fbq.mock.calls[0][2]).toEqual({
      content_type: "product",
      content_ids: ["shopify_ZZ_7012345_40123456789"],
      currency: "EUR",
      value: 120,
    });
    expect(fbq.mock.calls[0][3]).toEqual({
      eventID: expect.stringMatching(/./),
    });
    delete window.fbq;
  });

  it("uses Meta catalog content_ids and a unique eventID per call", () => {
    const fbq = vi.fn();
    window.fbq = fbq;
    allowMarketing();
    initializeClientTelemetry();

    dispatchAddToCart([{
      item_id: "RING-1",
      shopify_product_id: "111",
      shopify_variant_id: "222",
    }]);
    dispatchAddToCart([{
      item_id: "RING-1",
      shopify_product_id: "111",
      shopify_variant_id: "222",
    }]);

    expect(fbq).toHaveBeenCalledTimes(2);
    expect(fbq.mock.calls[0][2].content_ids).toEqual(["shopify_ZZ_111_222"]);
    expect(fbq.mock.calls[0][3].eventID).not.toEqual(fbq.mock.calls[1][3].eventID);
    delete window.fbq;
  });

  it("skips Meta when items lack a variant id (no wrong product-only id)", () => {
    const fbq = vi.fn();
    window.fbq = fbq;
    allowMarketing();
    initializeClientTelemetry();

    dispatchAddToCart([{
      item_id: "RING-1",
      shopify_product_id: "7012345",
    }]);

    expect(fbq).not.toHaveBeenCalled();
    delete window.fbq;
  });

  it("never calls fbq without marketing consent even when analytics is granted", () => {
    const fbq = vi.fn();
    window.fbq = fbq;
    allowAnalytics();
    initializeClientTelemetry();
    dispatchAddToCart([{
      item_id: "RING-1",
      shopify_product_id: "1",
      shopify_variant_id: "2",
    }]);
    expect(fbq).not.toHaveBeenCalled();
    delete window.fbq;
  });

  it("holds InitiateCheckout navigation only when fbq and marketing consent exist", async () => {
    const { metaInitiateCheckoutHoldMs, META_INITIATE_CHECKOUT_HOLD_MS } = await import("../client");
    expect(metaInitiateCheckoutHoldMs()).toBe(0);

    allowMarketing();
    expect(metaInitiateCheckoutHoldMs()).toBe(0);

    window.fbq = vi.fn();
    expect(metaInitiateCheckoutHoldMs()).toBe(META_INITIATE_CHECKOUT_HOLD_MS);
    delete window.fbq;
  });

  it("does not queue telemetry before analytics consent", () => {
    initializeClientTelemetry();
    publishClientTelemetry("navigation_start", { path: "/shop" });
    window.dispatchEvent(new CustomEvent(COMMERCE_EVENT_NAME, {
      detail: { event: "view_item", schemaVersion: 1, properties: { productSlug: "ring" } },
    }));

    expect((window as TestWindow).dataLayer).toEqual([]);
  });

  it("never forwards a storefront checkout completion as purchase", () => {
    allowAnalytics();
    initializeClientTelemetry();

    window.dispatchEvent(new CustomEvent(COMMERCE_EVENT_NAME, {
      detail: {
        event: "checkout_completed",
        schemaVersion: 1,
        properties: { orderId: "legacy-stripe-order" },
      },
    }));

    expect((window as TestWindow).dataLayer).toEqual([]);
  });

  it("mirrors GA ecommerce events to Clarity event/upgrade without payloads", () => {
    allowAnalytics();
    const clarity = vi.fn();
    (window as TestWindow).clarity = clarity;
    initializeClientTelemetry();

    window.dispatchEvent(new CustomEvent(COMMERCE_EVENT_NAME, {
      detail: {
        event: "add_to_cart",
        schemaVersion: 1,
        properties: {
          ecommerce: {
            currency: "EUR",
            value: 120,
            items: [{ item_id: "RING-1", item_name: "Silver ring", price: 120, quantity: 1 }],
          },
          metadata: { productSlug: "silver-ring", email: "hidden@example.com" },
        },
      },
    }));

    expect(clarity).toHaveBeenCalledWith("event", "add_to_cart");
    expect(clarity).toHaveBeenCalledWith("upgrade", "add_to_cart");
    for (const call of clarity.mock.calls) {
      expect(JSON.stringify(call)).not.toMatch(/email|EUR|120|Silver|ecommerce/i);
    }
  });

  it("does not call Clarity for commerce events without analytics consent", () => {
    const clarity = vi.fn();
    (window as TestWindow).clarity = clarity;
    initializeClientTelemetry();

    window.dispatchEvent(new CustomEvent(COMMERCE_EVENT_NAME, {
      detail: {
        event: "begin_checkout",
        schemaVersion: 1,
        properties: {
          ecommerce: {
            currency: "EUR",
            value: 50,
            items: [{ item_id: "RING-1", quantity: 1 }],
          },
        },
      },
    }));

    expect(clarity).not.toHaveBeenCalled();
  });
});
