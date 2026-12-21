import { PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";

import { readEnvValue } from "./support/env";

// Playwright does not load Next env files; CI injects DATABASE_URL.
readEnvValue("DATABASE_URL");

/**
 * Published StorefrontLocale rows must serve locale-prefixed storefront
 * routes (not 404) and set <html lang> to that locale. Locales come from
 * the registry seeded for CI (`scripts/ci/seed-shop-filter-fixture.mjs`).
 * Wired in the existing storefront-smoke Playwright step.
 */

const LOCAL_DB_HOSTS = new Set(["localhost", "127.0.0.1", "postgres"]);
const LOCALE_PATHS = ["", "/shop"] as const;

function assertLocalRegistryDatabase(): void {
  const databaseUrl = process.env.DATABASE_URL ?? "";
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required to read published locales from the registry");
  }

  let hostname: string;
  try {
    hostname = new URL(databaseUrl).hostname;
  } catch {
    throw new Error("DATABASE_URL is not a valid URL");
  }

  if (!LOCAL_DB_HOSTS.has(hostname)) {
    throw new Error(
      `refusing to read StorefrontLocale from non-local host ${hostname}`,
    );
  }
}

async function publishedRouteSegments(): Promise<string[]> {
  assertLocalRegistryDatabase();
  const db = new PrismaClient();
  try {
    const rows = await db.storefrontLocale.findMany({
      where: { status: "PUBLISHED", isPublished: true, deletedAt: null },
      orderBy: { sortOrder: "asc" },
      select: { routeSegment: true },
    });
    return rows.map((row) => row.routeSegment);
  } finally {
    await db.$disconnect();
  }
}

test.describe("published registry locale routes", () => {
  test("published locales from the registry do not 404 and set html lang", async ({
    page,
    request,
  }) => {
    const locales = await publishedRouteSegments();
    expect(
      locales.length,
      "CI seed/registry must expose at least one published locale",
    ).toBeGreaterThan(0);

    for (const locale of locales) {
      for (const suffix of LOCALE_PATHS) {
        const href = `/${locale}${suffix}`;
        const response = await request.get(href);
        expect(response.status(), `${href} returned 404`).not.toBe(404);
        expect(response.status(), `${href} must be 200`).toBe(200);

        await page.goto(href);
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
      }
    }
  });
});
