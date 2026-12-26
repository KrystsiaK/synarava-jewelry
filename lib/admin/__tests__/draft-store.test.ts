import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createDraftStore, sameText } from "@/lib/admin/draft-store";

const STORAGE_KEY = "adm-draft:test";

describe("sameText", () => {
  it("treats CRLF and CR as LF and does not trim", () => {
    expect(sameText("a\r\nb", "a\nb")).toBe(true);
    expect(sameText("a\rb", "a\nb")).toBe(true);
    expect(sameText(" Love it ", "Love it")).toBe(false);
    expect(sameText("Love it", "Love it")).toBe(true);
  });
});

describe("createDraftStore", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it("compares a field against its saved base", () => {
    const store = createDraftStore(STORAGE_KEY);
    store.set("r1", "body", "Love it", "Love it");
    expect(store.getSnapshot()).toEqual({});

    store.set("r1", "body", "Love it a lot", "Love it");
    expect(store.getSnapshot()).toEqual({
      r1: { body: { base: "Love it", value: "Love it a lot" } },
    });
  });

  it("keeps the original base when the field already has a draft", () => {
    const store = createDraftStore(STORAGE_KEY);
    store.set("r1", "body", "Adoro muito", "Adoro");
    store.set("r1", "body", "Gosto imenso", "OTHER");
    expect(store.getSnapshot().r1?.body).toEqual({ base: "Adoro", value: "Gosto imenso" });
  });

  it("drops one item or every item on reset", () => {
    const store = createDraftStore(STORAGE_KEY);
    store.set("r1", "body", "Edited", "Love it");
    store.set("r2", "body", "Also", "Nice");
    store.reset("r1");
    expect(store.getSnapshot()).toEqual({
      r2: { body: { base: "Nice", value: "Also" } },
    });
    store.reset();
    expect(store.getSnapshot()).toEqual({});
  });

  it("deletes the field when markSaved matches the sent value", () => {
    const store = createDraftStore(STORAGE_KEY);
    store.set("r1", "body", "Edited", "Love it");
    store.markSaved("r1", { body: "Edited" });
    expect(store.getSnapshot()).toEqual({});
  });

  it("keeps text typed during Save and moves the base to the sent value", () => {
    const store = createDraftStore(STORAGE_KEY);
    store.set("r1", "body", "Edited", "Love it");
    store.set("r1", "body", "Edited more", "Love it");
    store.markSaved("r1", { body: "Edited" });
    expect(store.getSnapshot().r1?.body).toEqual({ base: "Edited", value: "Edited more" });
  });

  it("persists only item ids and field text in sessionStorage", () => {
    const store = createDraftStore(STORAGE_KEY);
    store.set("r1", "body", "Gosto", "Adoro");
    const raw = sessionStorage.getItem(STORAGE_KEY);
    expect(raw).toBeTruthy();
    expect(raw).not.toMatch(/@|author|email|photo|token/i);
    const parsed = JSON.parse(raw!) as Record<string, unknown>;
    expect(Object.keys(parsed)).toEqual(["r1"]);
    expect(JSON.stringify(parsed)).toContain("Gosto");
  });

  it("drops invalid stored data silently", () => {
    sessionStorage.setItem(STORAGE_KEY, "{not json");
    const broken = createDraftStore(STORAGE_KEY);
    broken.subscribe(() => undefined);
    expect(broken.getSnapshot()).toEqual({});

    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ r1: { body: { title: 1, value: "x" } } }));
    const invalid = createDraftStore(STORAGE_KEY);
    invalid.subscribe(() => undefined);
    expect(invalid.getSnapshot()).toEqual({});
  });

  it("keeps working from memory when storage is unavailable", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    const store = createDraftStore(STORAGE_KEY);
    store.set("r1", "body", "Still here", "Love it");
    expect(store.getSnapshot().r1?.body?.value).toBe("Still here");
  });

  it("returns an empty server snapshot", () => {
    const store = createDraftStore(STORAGE_KEY);
    store.set("r1", "body", "Edited", "Love it");
    expect(store.getServerSnapshot()).toEqual({});
  });
});
