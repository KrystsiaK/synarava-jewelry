import { describe, expect, it } from "vitest";

import {
  adminReviewsListSchema,
  parseAdminReviewsListState,
  toAdminReviewListFilters,
} from "@/lib/admin/reviews-list-state";
import { listStateToSearchString } from "@/lib/list-state";

describe("admin reviews list-state", () => {
  it("parses filters from search params", () => {
    const state = parseAdminReviewsListState({ rating: "5", q: " lava ", page: "2" });
    expect(toAdminReviewListFilters(state)).toEqual({ rating: 5, q: "lava", page: 2, pageSize: 100 });
  });

  it("ignores removed filters in old bookmarks instead of hiding reviews silently", () => {
    const state = parseAdminReviewsListState({ status: "HIDDEN", from: "2026-01-01" });
    expect(toAdminReviewListFilters(state)).toEqual({ page: 1, pageSize: 100 });
  });

  it("round-trips shareable query strings", () => {
    const state = parseAdminReviewsListState({ rating: "1", q: "ana" });
    const qs = listStateToSearchString(adminReviewsListSchema, state);
    expect(qs).toContain("rating=1");
    expect(qs).toContain("q=ana");
  });
});
