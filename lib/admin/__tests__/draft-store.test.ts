import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  REVIEWS_DRAFT_STORAGE_KEY,
  createReviewsDraftStore,
  sameText,
} from "@/lib/admin/draft-store";

const saved = { title: "Beautiful", body: "Love it" };

describe("sameText", () => {
  it("treats CRLF and CR as LF and does not trim", () => {
    expect(sameText("a\r\nb", "a\nb")).toBe(true);
    expect(sameText("a\rb", "a\nb")).toBe(true);
    expect(sameText(" Love it ", "Love it")).toBe(false);
    expect(sameText("Love it", "Love it")).toBe(true);
  });
});

describe("reviews draft store", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it("compares against the saved copy instead of tracking a dirty flag", () => {
    const store = createReviewsDraftStore();
    store.set("r1", "original", "body", "Love it", saved);
    expect(store.getCopy("r1", "original")).toBeNull();
    expect(store.hasDrafts()).toBe(false);

    store.set("r1", "original", "body", "Love it a lot", saved);
    expect(store.getCopy("r1", "original")).toEqual({
      title: "Beautiful",
      body: "Love it a lot",
    });
    expect(store.hasDrafts()).toBe(true);
    expect(store.dirtyLocales("r1")).toEqual(["original"]);
  });

  it("keeps the original base when the field already has a draft", () => {
    const store = createReviewsDraftStore();
    store.set("r1", "pt", "body", "Adoro muito", { title: "Bela", body: "Adoro" });
    store.set("r1", "pt", "body", "Gosto imenso", { title: "CHANGED", body: "OTHER" });
    expect(store.getBase("r1", "pt")).toEqual({ title: "Bela", body: "Adoro" });
    expect(store.getCopy("r1", "pt")?.body).toBe("Gosto imenso");
  });

  it("deletes the draft entry on undo", () => {
    const store = createReviewsDraftStore();
    store.set("r1", "original", "title", "Quiet", saved);
    store.undo("r1", "original");
    expect(store.getCopy("r1", "original")).toBeNull();
    expect(store.hasDrafts()).toBe(false);
  });

  it("deletes the entry when markSaved matches the sent copy", () => {
    const store = createReviewsDraftStore();
    store.set("r1", "original", "body", "Edited", saved);
    store.markSaved("r1", "original", { title: "Beautiful", body: "Edited" });
    expect(store.getCopy("r1", "original")).toBeNull();
    expect(store.hasDrafts()).toBe(false);
  });

  it("keeps text typed during Save and moves the base to the sent copy", () => {
    const store = createReviewsDraftStore();
    store.set("r1", "original", "body", "Edited", saved);
    store.set("r1", "original", "body", "Edited more", saved);
    store.markSaved("r1", "original", { title: "Beautiful", body: "Edited" });
    expect(store.getCopy("r1", "original")).toEqual({
      title: "Beautiful",
      body: "Edited more",
    });
    expect(store.getBase("r1", "original")).toEqual({
      title: "Beautiful",
      body: "Edited",
    });
  });

  it("persists only review ids and title or body in sessionStorage", () => {
    const store = createReviewsDraftStore();
    store.set("r1", "pt", "body", "Gosto", { title: "Bela", body: "Adoro" });
    const raw = sessionStorage.getItem(REVIEWS_DRAFT_STORAGE_KEY);
    expect(raw).toBeTruthy();
    expect(raw).not.toMatch(/@|author|email|photo|token/i);
    const parsed = JSON.parse(raw!) as Record<string, unknown>;
    expect(Object.keys(parsed)).toEqual(["r1"]);
    expect(JSON.stringify(parsed)).toContain("Gosto");
  });

  it("drops invalid stored data silently", () => {
    sessionStorage.setItem(REVIEWS_DRAFT_STORAGE_KEY, "{not json");
    const broken = createReviewsDraftStore();
    broken.hydrate();
    expect(broken.hasDrafts()).toBe(false);

    sessionStorage.setItem(
      REVIEWS_DRAFT_STORAGE_KEY,
      JSON.stringify({ r1: { pt: { title: 1, body: "x" } } }),
    );
    const invalid = createReviewsDraftStore();
    invalid.hydrate();
    expect(invalid.hasDrafts()).toBe(false);
  });

  it("keeps working from memory when storage is unavailable", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    const store = createReviewsDraftStore();
    store.set("r1", "original", "body", "Still here", saved);
    expect(store.getCopy("r1", "original")?.body).toBe("Still here");
  });

  it("returns an empty server snapshot", () => {
    const store = createReviewsDraftStore();
    store.set("r1", "original", "body", "Edited", saved);
    expect(store.getServerSnapshot()).toEqual({});
  });

  it("keeps typed text when the base moves to the copy saved elsewhere", () => {
    const store = createReviewsDraftStore();
    store.set("r1", "original", "body", "Mine", saved);
    store.rebase("r1", "original", { title: "Beautiful", body: "Someone else" });
    expect(store.getCopy("r1", "original")).toEqual({ title: "Beautiful", body: "Mine" });
    expect(store.getBase("r1", "original")).toEqual({ title: "Beautiful", body: "Someone else" });
  });
});
