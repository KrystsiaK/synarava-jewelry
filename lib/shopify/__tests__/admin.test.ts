import { beforeEach, describe, expect, it, vi } from "vitest";

const mockedEnv = vi.hoisted(() => ({
  SHOPIFY_STORE_DOMAIN: "synarava.myshopify.com" as string | undefined,
  SHOPIFY_CLIENT_ID: "client-id" as string | undefined,
  SHOPIFY_CLIENT_SECRET: "client-secret" as string | undefined,
  SHOPIFY_ADMIN_ACCESS_TOKEN: undefined as string | undefined,
  SHOPIFY_ADMIN_API_VERSION: "2026-07" as string | undefined,
}));

vi.mock("@/lib/env", () => ({ env: mockedEnv }));

describe("Shopify Admin authentication", () => {
  beforeEach(() => {
    vi.useRealTimers();
    vi.resetModules();
    vi.restoreAllMocks();
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    // Isolated from the real registry so these tests stay deterministic as
    // more locales get registered in the dev DB over time. vi.doMock (not
    // the hoisted vi.mock) because this file dynamically re-imports
    // @/lib/shopify/admin after vi.resetModules() in every test.
    vi.doMock("@/lib/i18n/storefront-locale-registry", () => ({
      listStorefrontLocales: vi.fn().mockResolvedValue([
        { code: "en", routeSegment: "en", shopifyLocale: "en", name: "English", nativeName: "English", isDefault: true, isPublished: true },
        { code: "pt", routeSegment: "pt", shopifyLocale: "pt-PT", name: "Portuguese", nativeName: "Português", isDefault: false, isPublished: true },
      ]),
    }));
    mockedEnv.SHOPIFY_STORE_DOMAIN = "synarava.myshopify.com";
    mockedEnv.SHOPIFY_CLIENT_ID = "client-id";
    mockedEnv.SHOPIFY_CLIENT_SECRET = "client-secret";
    mockedEnv.SHOPIFY_ADMIN_ACCESS_TOKEN = undefined;
    mockedEnv.SHOPIFY_ADMIN_API_VERSION = "2026-07";
  });

  it("exchanges client credentials once and reuses the cached token", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: "admin-token", expires_in: 86_399 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockImplementation(async () =>
        new Response(JSON.stringify({ data: { shop: { name: "Synarava" } } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );

    const { shopifyAdminRequest } = await import("@/lib/shopify/admin");
    await shopifyAdminRequest("query Shop { shop { name } }");
    await shopifyAdminRequest("query Shop { shop { name } }");

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "https://synarava.myshopify.com/admin/oauth/access_token",
    );
    const tokenRequest = fetchMock.mock.calls[0]?.[1];
    expect(tokenRequest?.headers).toEqual({
      "Content-Type": "application/x-www-form-urlencoded",
    });
    expect(String(tokenRequest?.body)).toContain("grant_type=client_credentials");
    expect(String(tokenRequest?.body)).toContain("client_id=client-id");
    expect(String(tokenRequest?.body)).toContain("client_secret=client-secret");
    expect(fetchMock.mock.calls[1]?.[1]?.headers).toMatchObject({
      "X-Shopify-Access-Token": "admin-token",
    });
    expect(fetchMock.mock.calls[2]?.[1]?.headers).toMatchObject({
      "X-Shopify-Access-Token": "admin-token",
    });
  });

  it("refreshes the token and retries once after an unauthorized response", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: "expired-token", expires_in: 86_399 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 401, statusText: "Unauthorized" }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: "fresh-token", expires_in: 86_399 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { shop: { name: "Synarava" } } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );

    const { shopifyAdminRequest } = await import("@/lib/shopify/admin");
    const result = await shopifyAdminRequest<{ shop: { name: string } }>(
      "query Shop { shop { name } }",
    );

    expect(result.shop.name).toBe("Synarava");
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(fetchMock.mock.calls[3]?.[1]?.headers).toMatchObject({
      "X-Shopify-Access-Token": "fresh-token",
    });
  });

  it("uses a static access token when client credentials are absent", async () => {
    mockedEnv.SHOPIFY_CLIENT_ID = undefined;
    mockedEnv.SHOPIFY_CLIENT_SECRET = undefined;
    mockedEnv.SHOPIFY_ADMIN_ACCESS_TOKEN = "static-token";
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ data: { shop: { name: "Synarava" } } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const { shopifyAdminRequest } = await import("@/lib/shopify/admin");
    await shopifyAdminRequest("query Shop { shop { name } }");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toMatchObject({
      "X-Shopify-Access-Token": "static-token",
    });
  });

  it("names the HTTP status when Shopify refuses the token with a plain-text errors field", async () => {
    mockedEnv.SHOPIFY_CLIENT_ID = undefined;
    mockedEnv.SHOPIFY_CLIENT_SECRET = undefined;
    mockedEnv.SHOPIFY_ADMIN_ACCESS_TOKEN = "static-token";
    vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      Response.json({ errors: "[API] Invalid API key or access token" }, { status: 401 }));

    const { shopifyAdminRequest } = await import("@/lib/shopify/admin");
    await expect(shopifyAdminRequest("query Shop { shop { name } }")).rejects.toThrow(/401/);
  });

  it("reports translation scopes and whether Portuguese is published", async () => {
    mockedEnv.SHOPIFY_CLIENT_ID = undefined;
    mockedEnv.SHOPIFY_CLIENT_SECRET = undefined;
    mockedEnv.SHOPIFY_ADMIN_ACCESS_TOKEN = "static-token";
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: {
          shop: { name: "Synarava", myshopifyDomain: "synarava.myshopify.com" },
          productsCount: { count: 4, precision: "EXACT" },
          locations: { nodes: [] },
          publications: { nodes: [] },
          currentAppInstallation: { accessScopes: [
            "write_products", "write_inventory", "write_publications", "read_translations", "write_translations", "read_locales",
            "write_product_reviews", "read_metaobjects", "write_metaobjects", "read_metaobject_definitions", "write_metaobject_definitions",
            "read_customers", "read_orders", "read_products", "write_customers", "read_returns",
          ].map((handle) => ({ handle })) },
        } }), { status: 200, headers: { "Content-Type": "application/json" } }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: {
          shopLocales: [
            { locale: "en", name: "English", primary: true, published: true },
            { locale: "pt-PT", name: "Portuguese", primary: false, published: true },
          ],
        } }), { status: 200, headers: { "Content-Type": "application/json" } }),
      );

    const { testShopifyAdminConnection } = await import("@/lib/shopify/admin");
    const connection = await testShopifyAdminConnection();

    expect(connection.missingScopes).toEqual([]);
    expect(connection.missingTranslationScopes).toEqual([]);
    expect(connection.missingEditorialScopes).toEqual([]);
    expect(connection).not.toHaveProperty("missingReviewScopes");
    expect(connection.missingWishlistScopes).toEqual([]);
    expect(connection.missingReturnsScopes).toEqual([]);
    expect(connection.unpublishedLocales).toEqual([]);
  });

  it("keeps translation scopes out of the blocking missingScopes list", async () => {
    mockedEnv.SHOPIFY_CLIENT_ID = undefined;
    mockedEnv.SHOPIFY_CLIENT_SECRET = undefined;
    mockedEnv.SHOPIFY_ADMIN_ACCESS_TOKEN = "static-token";
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ data: {
        shop: { name: "Synarava", myshopifyDomain: "synarava.myshopify.com" },
        productsCount: { count: 4, precision: "EXACT" },
        locations: { nodes: [] },
        publications: { nodes: [] },
        currentAppInstallation: { accessScopes: [
          "write_products", "write_inventory", "write_publications",
        ].map((handle) => ({ handle })) },
      } }), { status: 200, headers: { "Content-Type": "application/json" } }),
    );

    const { testShopifyAdminConnection } = await import("@/lib/shopify/admin");
    const connection = await testShopifyAdminConnection();

    expect(connection.missingScopes).toEqual([]);
    expect(connection.missingTranslationScopes).toEqual([
      "read_translations", "write_translations", "read_locales or read_markets_home",
    ]);
    expect(connection.missingEditorialScopes).toEqual([
      "read_metaobjects", "write_metaobjects", "read_metaobject_definitions", "write_metaobject_definitions",
    ]);
    expect(connection).not.toHaveProperty("missingReviewScopes");
    expect(connection.missingWishlistScopes).toEqual(["read_customers", "write_customers"]);
    expect(connection.missingReturnsScopes).toEqual(["read_returns"]);
    expect(connection.unpublishedLocales).toEqual([{ code: "pt", name: "Portuguese", shopifyLocale: "pt-PT" }]);
  });

  it("reports missing locale access without querying the protected shopLocales field", async () => {
    mockedEnv.SHOPIFY_CLIENT_ID = undefined;
    mockedEnv.SHOPIFY_CLIENT_SECRET = undefined;
    mockedEnv.SHOPIFY_ADMIN_ACCESS_TOKEN = "static-token";
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ data: {
        shop: { name: "Synarava", myshopifyDomain: "synarava.myshopify.com" },
        productsCount: { count: 4, precision: "EXACT" },
        locations: { nodes: [] },
        publications: { nodes: [] },
        currentAppInstallation: { accessScopes: [
          "write_products", "write_inventory", "write_publications", "read_translations", "write_translations",
        ].map((handle) => ({ handle })) },
      } }), { status: 200, headers: { "Content-Type": "application/json" } }),
    );

    const { testShopifyAdminConnection } = await import("@/lib/shopify/admin");
    const connection = await testShopifyAdminConnection();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const request = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as { query: string };
    expect(request.query).not.toContain("shopLocales");
    expect(connection.missingScopes).toEqual([]);
    expect(connection.missingTranslationScopes).toContain("read_locales or read_markets_home");
    expect(connection.locales).toEqual([]);
    expect(connection.unpublishedLocales).toEqual([{ code: "pt", name: "Portuguese", shopifyLocale: "pt-PT" }]);
  });

  it("logs extensions.cost on success without document or variables", async () => {
    mockedEnv.SHOPIFY_CLIENT_ID = undefined;
    mockedEnv.SHOPIFY_CLIENT_SECRET = undefined;
    mockedEnv.SHOPIFY_ADMIN_ACCESS_TOKEN = "static-token";
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({
        data: { product: { id: "gid://shopify/Product/1", title: "Secret Title", sku: "SKU-SECRET" } },
        extensions: {
          cost: {
            requestedQueryCost: 12,
            actualQueryCost: 4,
            throttleStatus: {
              maximumAvailable: 2000,
              currentlyAvailable: 1996,
              restoreRate: 100,
            },
          },
        },
      }), { status: 200, headers: { "Content-Type": "application/json" } }),
    );

    const { shopifyAdminRequest } = await import("@/lib/shopify/admin");
    const result = await shopifyAdminRequest<{ product: { id: string } }>(
      "query SynaravaProduct($id: ID!) { product(id: $id) { id title } }",
      {
        id: "gid://shopify/Product/1",
        title: "Honey Pearl Necklace",
        sku: "HP-001",
        imageUrl: "https://cdn.shopify.com/secret.jpg",
        token: "shpat_should_never_log",
      },
    );

    expect(result.product.id).toBe("gid://shopify/Product/1");
    expect(info).toHaveBeenCalledTimes(1);
    const logLine = String(info.mock.calls[0]?.[0]);
    const payload = JSON.parse(logLine) as Record<string, unknown>;
    expect(payload).toMatchObject({
      event: "shopify.admin.request",
      operation: "SynaravaProduct",
      httpStatus: 200,
      requestedQueryCost: 12,
      actualQueryCost: 4,
      maximumAvailable: 2000,
      currentlyAvailable: 1996,
      restoreRate: 100,
      success: true,
    });
    expect(typeof payload.durationMs).toBe("number");
    expect(logLine).not.toContain("Honey Pearl");
    expect(logLine).not.toContain("HP-001");
    expect(logLine).not.toContain("cdn.shopify.com");
    expect(logLine).not.toContain("shpat_");
    expect(logLine).not.toContain("Secret Title");
    expect(logLine).not.toContain("variables");
    expect(logLine).not.toContain("product(id:");
  });

  it("keeps GraphQL error behavior and still logs cost from failed payloads", async () => {
    mockedEnv.SHOPIFY_CLIENT_ID = undefined;
    mockedEnv.SHOPIFY_CLIENT_SECRET = undefined;
    mockedEnv.SHOPIFY_ADMIN_ACCESS_TOKEN = "static-token";
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({
        errors: [{ message: "Access denied for products field." }],
        extensions: {
          cost: {
            requestedQueryCost: 8,
            actualQueryCost: 2,
            throttleStatus: {
              maximumAvailable: 2000,
              currentlyAvailable: 1998,
              restoreRate: 100,
            },
          },
        },
      }), { status: 200, headers: { "Content-Type": "application/json" } }),
    );

    const { shopifyAdminRequest, ShopifyAdminError } = await import("@/lib/shopify/admin");
    await expect(
      shopifyAdminRequest("query SynaravaProducts { products(first: 1) { nodes { id } } }", {
        sku: "NEVER-LOG-SKU",
      }),
    ).rejects.toSatisfy((error: unknown) =>
      error instanceof ShopifyAdminError
      && error.message === "Access denied for products field."
      && Array.isArray(error.details)
      && error.details?.[0]?.message === "Access denied for products field.",
    );

    expect(info).toHaveBeenCalledTimes(1);
    const logLine = String(info.mock.calls[0]?.[0]);
    const payload = JSON.parse(logLine) as Record<string, unknown>;
    expect(payload).toMatchObject({
      event: "shopify.admin.request",
      operation: "SynaravaProducts",
      success: false,
      requestedQueryCost: 8,
      actualQueryCost: 2,
      currentlyAvailable: 1998,
    });
    expect(logLine).not.toContain("NEVER-LOG-SKU");
  });

  it("retries HTTP 429 with Retry-After then succeeds", async () => {
    mockedEnv.SHOPIFY_CLIENT_ID = undefined;
    mockedEnv.SHOPIFY_CLIENT_SECRET = undefined;
    mockedEnv.SHOPIFY_ADMIN_ACCESS_TOKEN = "static-token";
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    vi.useFakeTimers();
    const fetchMock = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({
          errors: [{ message: "Throttled", extensions: { code: "THROTTLED" } }],
          extensions: {
            cost: {
              requestedQueryCost: 100,
              actualQueryCost: null,
              throttleStatus: { maximumAvailable: 2000, currentlyAvailable: 0, restoreRate: 100 },
            },
          },
        }), {
          status: 429,
          statusText: "Too Many Requests",
          headers: { "Content-Type": "application/json", "Retry-After": "1" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({
          data: { shop: { name: "Synarava" } },
          extensions: {
            cost: {
              requestedQueryCost: 1,
              actualQueryCost: 1,
              throttleStatus: { maximumAvailable: 2000, currentlyAvailable: 1999, restoreRate: 100 },
            },
          },
        }), { status: 200, headers: { "Content-Type": "application/json" } }),
      );

    const { shopifyAdminRequest } = await import("@/lib/shopify/admin");
    const pending = shopifyAdminRequest<{ shop: { name: string } }>("query SynaravaShop { shop { name } }");
    await vi.runAllTimersAsync();
    await expect(pending).resolves.toEqual({ shop: { name: "Synarava" } });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it("retries GraphQL THROTTLED then succeeds", async () => {
    mockedEnv.SHOPIFY_CLIENT_ID = undefined;
    mockedEnv.SHOPIFY_CLIENT_SECRET = undefined;
    mockedEnv.SHOPIFY_ADMIN_ACCESS_TOKEN = "static-token";
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    vi.useFakeTimers();
    const fetchMock = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({
          errors: [{ message: "Throttled", extensions: { code: "THROTTLED" } }],
          extensions: {
            cost: {
              requestedQueryCost: 50,
              actualQueryCost: null,
              throttleStatus: { maximumAvailable: 2000, currentlyAvailable: 10, restoreRate: 100 },
            },
          },
        }), { status: 200, headers: { "Content-Type": "application/json" } }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({
          data: { shop: { name: "Synarava" } },
          extensions: {
            cost: {
              requestedQueryCost: 1,
              actualQueryCost: 1,
              throttleStatus: { maximumAvailable: 2000, currentlyAvailable: 1999, restoreRate: 100 },
            },
          },
        }), { status: 200, headers: { "Content-Type": "application/json" } }),
      );

    const { shopifyAdminRequest } = await import("@/lib/shopify/admin");
    const pending = shopifyAdminRequest<{ shop: { name: string } }>("query SynaravaShop { shop { name } }");
    await vi.runAllTimersAsync();
    await expect(pending).resolves.toEqual({ shop: { name: "Synarava" } });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it("throws a friendly rate-limit message after the retry cap", async () => {
    mockedEnv.SHOPIFY_CLIENT_ID = undefined;
    mockedEnv.SHOPIFY_CLIENT_SECRET = undefined;
    mockedEnv.SHOPIFY_ADMIN_ACCESS_TOKEN = "static-token";
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    vi.useFakeTimers();
    const throttledBody = () => new Response(JSON.stringify({
      errors: [{ message: "Throttled", extensions: { code: "THROTTLED" } }],
      extensions: {
        cost: {
          requestedQueryCost: 100,
          actualQueryCost: null,
          throttleStatus: { maximumAvailable: 2000, currentlyAvailable: 0, restoreRate: 100 },
        },
      },
    }), { status: 200, headers: { "Content-Type": "application/json" } });
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => throttledBody());

    const { shopifyAdminRequest, ShopifyAdminError } = await import("@/lib/shopify/admin");
    const pending = shopifyAdminRequest("query SynaravaShop { shop { name } }").then(
      (value) => ({ ok: true as const, value }),
      (error: unknown) => ({ ok: false as const, error }),
    );
    await vi.runAllTimersAsync();
    const result = await pending;
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("expected failure");
    expect(result.error).toBeInstanceOf(ShopifyAdminError);
    expect((result.error as Error).message).toBe(
      "Shopify is rate-limiting requests; wait a few seconds and try again",
    );
    expect((result.error as Error).message).not.toMatch(/^Throttled$/i);
    expect(vi.mocked(globalThis.fetch).mock.calls.length).toBeGreaterThanOrEqual(5);
    vi.useRealTimers();
  });

  it("does not retry non-throttle GraphQL errors", async () => {
    mockedEnv.SHOPIFY_CLIENT_ID = undefined;
    mockedEnv.SHOPIFY_CLIENT_SECRET = undefined;
    mockedEnv.SHOPIFY_ADMIN_ACCESS_TOKEN = "static-token";
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({
        errors: [{ message: "Access denied for products field." }],
        extensions: {
          cost: {
            requestedQueryCost: 8,
            actualQueryCost: 2,
            throttleStatus: { maximumAvailable: 2000, currentlyAvailable: 1998, restoreRate: 100 },
          },
        },
      }), { status: 200, headers: { "Content-Type": "application/json" } }),
    );

    const { shopifyAdminRequest, ShopifyAdminError } = await import("@/lib/shopify/admin");
    await expect(shopifyAdminRequest("query SynaravaProducts { products(first: 1) { nodes { id } } }"))
      .rejects.toSatisfy((error: unknown) =>
        error instanceof ShopifyAdminError && error.message === "Access denied for products field.",
      );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not retry non-throttle mutation failures", async () => {
    mockedEnv.SHOPIFY_CLIENT_ID = undefined;
    mockedEnv.SHOPIFY_CLIENT_SECRET = undefined;
    mockedEnv.SHOPIFY_ADMIN_ACCESS_TOKEN = "static-token";
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({
        errors: [{ message: "Product not found" }],
      }), { status: 200, headers: { "Content-Type": "application/json" } }),
    );

    const { shopifyAdminRequest, ShopifyAdminError } = await import("@/lib/shopify/admin");
    await expect(
      shopifyAdminRequest(
        `mutation SynaravaProductDelete($input: ProductDeleteInput!) {
          productDelete(input: $input) { deletedProductId }
        }`,
        { input: { id: "gid://shopify/Product/1" } },
      ),
    ).rejects.toSatisfy((error: unknown) =>
      error instanceof ShopifyAdminError && error.message === "Product not found",
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retries mutation only on explicit THROTTLED, not on budget shortfall alone", async () => {
    mockedEnv.SHOPIFY_CLIENT_ID = undefined;
    mockedEnv.SHOPIFY_CLIENT_SECRET = undefined;
    mockedEnv.SHOPIFY_ADMIN_ACCESS_TOKEN = "static-token";
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({
        errors: [{ message: "Product not found" }],
        extensions: {
          cost: {
            requestedQueryCost: 50,
            actualQueryCost: 0,
            throttleStatus: { maximumAvailable: 2000, currentlyAvailable: 10, restoreRate: 100 },
          },
        },
      }), { status: 200, headers: { "Content-Type": "application/json" } }),
    );

    const { shopifyAdminRequest, ShopifyAdminError } = await import("@/lib/shopify/admin");
    await expect(
      shopifyAdminRequest(
        `mutation SynaravaProductSet($input: ProductSetInput!) {
          productSet(input: $input) { product { id } }
        }`,
        { input: { title: "Secret Title" } },
      ),
    ).rejects.toSatisfy((error: unknown) =>
      error instanceof ShopifyAdminError && error.message === "Product not found",
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
