import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({ findMany: vi.fn() }));

vi.mock("@/lib/db", () => ({
  db: { storefrontLocale: { findMany: mocks.findMany } },
}));

import { invalidateStorefrontLocaleCache } from "@/lib/i18n/storefront-locale-cache";
import { config as proxyConfig, proxy } from "@/proxy";

const REGISTRY_ROWS = [
  {
    code: "en",
    routeSegment: "en",
    isDefault: true,
    status: "PUBLISHED",
    isPublished: true,
    deletedAt: null,
    retiredAt: null,
  },
  {
    code: "pt",
    routeSegment: "pt",
    isDefault: false,
    status: "PUBLISHED",
    isPublished: true,
    deletedAt: null,
    retiredAt: null,
  },
  {
    code: "ru",
    routeSegment: "ru",
    isDefault: false,
    status: "DRAFT",
    isPublished: false,
    deletedAt: null,
    retiredAt: null,
  },
];

beforeEach(() => {
  mocks.findMany.mockReset();
  mocks.findMany.mockResolvedValue(REGISTRY_ROWS);
  invalidateStorefrontLocaleCache();
});

describe("storefront Content Security Policy", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("allows the Shopify privacy banner font CDN and consent endpoint", async () => {
    vi.stubEnv(
      "NEXT_PUBLIC_SHOPIFY_CHECKOUT_ROOT_DOMAIN",
      "checkout.synarava.test",
    );

    const response = await proxy(
      new NextRequest("https://shop.synarava.test/en/login"),
    );
    const csp = response.headers.get("Content-Security-Policy");
    const connectDirective = csp
      ?.split("; ")
      .find((directive) => directive.startsWith("connect-src "));

    expect(csp).toContain(
      "font-src 'self' data: https://cdn.shopify.com https://*.shopifycdn.com",
    );
    expect(connectDirective).toContain("https://checkout.synarava.test");
  });

  it("allows consent-gated analytics and advertising destinations", async () => {
    const response = await proxy(new NextRequest("https://shop.synarava.test/en/"));
    const csp = response.headers.get("Content-Security-Policy") ?? "";
    const imageDirective = csp
      .split("; ")
      .find((directive) => directive.startsWith("img-src "));

    expect(csp).toContain("https://www.googletagmanager.com");
    expect(csp).toContain("https://connect.facebook.net");
    expect(csp).toContain("https://www.google-analytics.com");
    expect(csp).toContain("https://www.facebook.com");
    expect(imageDirective).toContain("https://www.googletagmanager.com");
  });

  it("allows Sentry EU browser ingest on connect-src without widening other origins", async () => {
    vi.stubEnv(
      "NEXT_PUBLIC_SHOPIFY_CHECKOUT_ROOT_DOMAIN",
      "checkout.synarava.test",
    );
    // Keep storage optional origins out so the fixed connect-src allowlist is exact.
    vi.stubEnv("S3_PUBLIC_URL", "");
    vi.stubEnv("S3_ENDPOINT", "");
    vi.stubEnv("S3_BUCKET", "");
    vi.stubEnv("S3_REGION", "");

    const response = await proxy(new NextRequest("https://shop.synarava.test/en/"));
    const csp = response.headers.get("Content-Security-Policy") ?? "";
    const connectDirective = csp
      .split("; ")
      .find((directive) => directive.startsWith("connect-src "));
    const connectSources = connectDirective?.slice("connect-src ".length).split(" ") ?? [];

    expect(connectSources).toEqual([
      "'self'",
      "https://www.google-analytics.com",
      "https://region1.google-analytics.com",
      "https://www.facebook.com",
      "https://*.clarity.ms",
      "https://*.ingest.de.sentry.io",
      "https://checkout.synarava.test",
    ]);
    expect(connectSources).not.toContain("https://*.ingest.sentry.io");
  });

  it("allows blob: media for local video previews", async () => {
    const response = await proxy(new NextRequest("https://shop.synarava.test/en/"));
    const csp = response.headers.get("Content-Security-Policy") ?? "";
    const mediaDirective = csp
      .split("; ")
      .find((directive) => directive.startsWith("media-src "));

    expect(mediaDirective).toBeDefined();
    expect(mediaDirective).toContain("blob:");
    expect(mediaDirective).toContain("'self'");
  });

  it("advertises CSP reporting endpoints without breaking the policy", async () => {
    const response = await proxy(new NextRequest("https://shop.synarava.test/en/"));
    const csp = response.headers.get("Content-Security-Policy") ?? "";

    expect(csp).toContain("report-uri /api/csp-report");
    expect(csp).toContain("report-to csp-endpoint");
    expect(response.headers.get("Reporting-Endpoints")).toBe(
      'csp-endpoint="/api/csp-report"',
    );
  });
});

describe("admin session proxy", () => {
  it("turns an unauthenticated admin action into a client-side login redirect", async () => {
    const response = await proxy(new NextRequest("https://synarava.test/admin/products/product-1", {
      method: "POST",
      headers: { "next-action": "stale-action-id" },
    }));

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-action-redirect")).toBe(
      "/admin/login?redirectTo=%2Fadmin%2Fproducts%2Fproduct-1;replace",
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("keeps a temporary redirect for an unauthenticated page request", async () => {
    const response = await proxy(new NextRequest("https://synarava.test/admin/products"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://synarava.test/admin/login?redirectTo=%2Fadmin%2Fproducts",
    );
    expect(response.cookies.get("synarava-admin-return-to")?.value).toBe("/admin/products");
  });

  it("remembers the intended admin path on an expired-action bounce", async () => {
    const response = await proxy(new NextRequest("https://synarava.test/admin/products/product-1", {
      method: "POST",
      headers: { "next-action": "stale-action-id" },
    }));

    expect(response.cookies.get("synarava-admin-return-to")?.value).toBe(
      "/admin/products/product-1",
    );
  });
});

describe("print/QR short-link matcher guards", () => {
  it("includes /ig and /gift in the proxy matcher (handled in proxy, not next.config)", () => {
    const source = proxyConfig.matcher?.[0]?.source ?? "";
    expect(source).not.toContain("ig(?:/|$)");
    expect(source).not.toContain("gift(?:/|$)");
  });
});

const SHORT_LINK_PUBLISHED_ROWS = [
  {
    code: "en",
    routeSegment: "en",
    isDefault: true,
    status: "PUBLISHED",
    isPublished: true,
    deletedAt: null,
    retiredAt: null,
  },
  {
    code: "pt",
    routeSegment: "pt",
    isDefault: false,
    status: "PUBLISHED",
    isPublished: true,
    deletedAt: null,
    retiredAt: null,
  },
  {
    code: "ru",
    routeSegment: "ru",
    isDefault: false,
    status: "PUBLISHED",
    isPublished: true,
    deletedAt: null,
    retiredAt: null,
  },
];

describe("print/QR short-link locale redirects", () => {
  beforeEach(() => {
    mocks.findMany.mockResolvedValue(SHORT_LINK_PUBLISHED_ROWS);
    invalidateStorefrontLocaleCache();
  });

  it("maps Accept-Language pt-PT to /pt/shop with card UTMs in one 307 hop", async () => {
    const response = await proxy(
      new NextRequest("https://synarava.test/gift/card", {
        headers: { "accept-language": "pt-PT,pt;q=0.9,en;q=0.8" },
      }),
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://synarava.test/pt/shop?utm_source=card&utm_medium=print&utm_campaign=packaging",
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("vary")).toBe("Accept-Language, Cookie");
  });

  it("maps Accept-Language ru to /ru/shop", async () => {
    const response = await proxy(
      new NextRequest("https://synarava.test/gift/box", {
        headers: { "accept-language": "ru" },
      }),
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://synarava.test/ru/shop?utm_source=box&utm_medium=print&utm_campaign=packaging",
    );
  });

  it("falls back to default when Accept-Language prefers an unpublished locale", async () => {
    const response = await proxy(
      new NextRequest("https://synarava.test/ig", {
        headers: { "accept-language": "de,de-DE;q=0.9" },
      }),
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://synarava.test/en/shop?utm_source=instagram&utm_medium=bio&utm_campaign=profile_link",
    );
  });

  it("prefers a published cookie over Accept-Language", async () => {
    const response = await proxy(
      new NextRequest("https://synarava.test/gift/card", {
        headers: {
          cookie: "synarava-locale=pt",
          "accept-language": "en",
        },
      }),
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://synarava.test/pt/shop?utm_source=card&utm_medium=print&utm_campaign=packaging",
    );
  });

  it("falls back to default on garbage Accept-Language", async () => {
    const response = await proxy(
      new NextRequest("https://synarava.test/gift", {
        headers: { "accept-language": "@@@,not-a-locale;q=xyz" },
      }),
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://synarava.test/en/shop");
  });

  it("issues 307 for every short-link path", async () => {
    for (const path of ["/ig", "/gift", "/gift/box", "/gift/card"]) {
      const response = await proxy(new NextRequest(`https://synarava.test${path}`));
      expect(response.status).toBe(307);
    }
  });
});

describe("registry-driven locale routing", () => {
  it("passes through a published locale prefix and sets x-locale", async () => {
    const response = await proxy(new NextRequest("https://synarava.test/pt/shop"));

    expect(response.headers.get("location")).toBeNull();
  });

  it("permanently redirects a bare path to the default locale with no cookie", async () => {
    const response = await proxy(new NextRequest("https://synarava.test/shop"));

    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("https://synarava.test/en/shop");
  });

  it.each([
    ["pt-PT,pt;q=0.9,en;q=0.8", undefined, "pt"],
    ["ru-RU,ru;q=0.9", undefined, "ru"],
    ["en-GB,en;q=0.9,pt;q=0.5", undefined, "en"],
    ["de-DE,de;q=0.9", undefined, "en"],
    ["@@@", undefined, "en"],
    ["pt-PT,pt;q=0.9", "ru", "ru"],
    ["pt-PT,pt;q=0.9", "xx", "pt"],
  ])("opens a bare product link for browser %s and saved choice %s in %s", async (language, saved, expected) => {
    mocks.findMany.mockResolvedValue(
      REGISTRY_ROWS.map((row) => ({ ...row, status: "PUBLISHED", isPublished: true })),
    );
    const headers = new Headers({ "accept-language": language });
    if (saved) headers.set("cookie", `synarava-locale=${saved}`);
    const response = await proxy(new NextRequest(
      "https://synarava.test/products/gala-bracelet?fbclid=abc&utm_source=ig&utm_campaign=x%20y",
      { headers },
    ));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      `https://synarava.test/${expected}/products/gala-bracelet?fbclid=abc&utm_source=ig&utm_campaign=x%20y`,
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("vary")).toBe("Accept-Language, Cookie");
  });

  it("keeps the permanent default for crawlers and for pages other than products", async () => {
    const crawler = await proxy(new NextRequest("https://synarava.test/products/gala-bracelet"));
    expect(crawler.status).toBe(308);
    expect(crawler.headers.get("location")).toBe("https://synarava.test/en/products/gala-bracelet");

    const shop = await proxy(new NextRequest("https://synarava.test/shop", { headers: { "accept-language": "pt" } }));
    expect(shop.status).toBe(308);
    expect(shop.headers.get("location")).toBe("https://synarava.test/en/shop");
  });

  it("temporarily redirects a bare path to a valid, published cookie locale", async () => {
    const response = await proxy(new NextRequest("https://synarava.test/shop", {
      headers: { cookie: "synarava-locale=pt" },
    }));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://synarava.test/pt/shop");
  });

  it("preserves print/QR utm query params on the locale redirect hop", async () => {
    const response = await proxy(
      new NextRequest(
        "https://synarava.test/shop?utm_source=box&utm_medium=print&utm_campaign=packaging",
        { headers: { cookie: "synarava-locale=pt" } },
      ),
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://synarava.test/pt/shop?utm_source=box&utm_medium=print&utm_campaign=packaging",
    );
  });

  it("ignores a cookie for a registered but unpublished locale and falls back to default", async () => {
    const response = await proxy(new NextRequest("https://synarava.test/shop", {
      headers: { cookie: "synarava-locale=ru" },
    }));

    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("https://synarava.test/en/shop");
  });

  it("ignores a cookie for a locale that was never registered", async () => {
    const response = await proxy(new NextRequest("https://synarava.test/shop", {
      headers: { cookie: "synarava-locale=de" },
    }));

    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("https://synarava.test/en/shop");
  });

  it("passes a registered-but-draft locale segment through (layout 404s it, not a redirect loop)", async () => {
    const response = await proxy(new NextRequest("https://synarava.test/ru/shop"));

    expect(response.headers.get("location")).toBeNull();
  });

  it("permanently redirects a retired locale to the default-language path", async () => {
    mocks.findMany.mockResolvedValue(
      REGISTRY_ROWS.map((row) =>
        row.routeSegment === "ru"
          ? { ...row, status: "RETIRED", isPublished: false, retiredAt: new Date() }
          : row,
      ),
    );
    invalidateStorefrontLocaleCache();

    const response = await proxy(new NextRequest("https://synarava.test/ru/shop"));

    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe("https://synarava.test/en/shop");
  });

  it("falls back to the emergency default segment when the registry is completely unreachable", async () => {
    mocks.findMany.mockRejectedValue(new Error("connection refused"));

    const response = await proxy(new NextRequest("https://synarava.test/shop"));

    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("https://synarava.test/en/shop");
  });

  it("does not redirect-loop /en when the registry is unreachable", async () => {
    mocks.findMany.mockRejectedValue(new Error("connection refused"));

    const response = await proxy(new NextRequest("https://synarava.test/en"));

    expect(response.headers.get("location")).toBeNull();
    expect(response.status).toBeLessThan(300);
  });

  it("does not redirect-loop /en when the registry table is empty", async () => {
    mocks.findMany.mockResolvedValue([]);

    const response = await proxy(new NextRequest("https://synarava.test/en"));

    expect(response.headers.get("location")).toBeNull();
    expect(response.status).toBeLessThan(300);
  });
});
