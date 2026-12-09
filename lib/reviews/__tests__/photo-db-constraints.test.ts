import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Parallel insert protection lives in Postgres CHECK + unique(reviewId, position).
 * This guard fails if the additive migration loses those constraints.
 */
describe("ProductReviewPhoto DB constraints", () => {
  it("migration enforces position 0..2 and unique(reviewId, position)", () => {
    const sql = readFileSync(
      join(
        process.cwd(),
        "prisma/migrations/20260309170000_product_review_photos/migration.sql",
      ),
      "utf8",
    );
    expect(sql).toMatch(/ProductReviewPhoto_position_range_check/);
    expect(sql).toMatch(/CHECK \("position" BETWEEN 0 AND 2\)/);
    expect(sql).toMatch(/ProductReviewPhoto_reviewId_position_key/);
  });
});
