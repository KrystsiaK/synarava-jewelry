import {
  defineListStateSchema,
  enumField,
  parseListState,
  stringField,
  type ListStateParamSource,
} from "@/lib/list-state";

import type { AdminReviewListFilters } from "@/lib/reviews/queries";

export const ADMIN_REVIEW_RATING_OPTIONS = [
  "ALL",
  "1",
  "2",
  "3",
  "4",
  "5",
] as const;

export type AdminReviewRatingFilter = (typeof ADMIN_REVIEW_RATING_OPTIONS)[number];

export const adminReviewsListSchema = defineListStateSchema({
  q: stringField({ key: "q" }),
  rating: enumField({
    key: "rating",
    defaultValue: "ALL" as AdminReviewRatingFilter,
    allowed: ADMIN_REVIEW_RATING_OPTIONS,
  }),
  page: stringField({ key: "page", defaultValue: "1" }),
});

export type AdminReviewsListState = {
  q: string;
  rating: AdminReviewRatingFilter;
  page: string;
};

export function parseAdminReviewsListState(
  source: ListStateParamSource,
): AdminReviewsListState {
  return parseListState(adminReviewsListSchema, source);
}

export function toAdminReviewListFilters(
  state: AdminReviewsListState,
): AdminReviewListFilters {
  const pageNum = Number.parseInt(state.page, 10);
  return {
    q: state.q.trim() ? state.q.trim() : undefined,
    rating: state.rating === "ALL" ? undefined : Number(state.rating),
    page: Number.isFinite(pageNum) && pageNum > 0 ? pageNum : 1,
    // The inbox groups by what needs attention, so a page has to hold plenty.
    pageSize: 100,
  };
}
