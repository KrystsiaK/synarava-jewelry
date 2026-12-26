"use client";

import { useSyncExternalStore } from "react";

import { reviewsDraftStore } from "@/lib/admin/draft-store";

export function useReviewsDrafts() {
  return useSyncExternalStore(
    reviewsDraftStore.subscribe,
    reviewsDraftStore.getSnapshot,
    reviewsDraftStore.getServerSnapshot,
  );
}
