import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createDraftStore, sameText } from "@/lib/admin/draft-store";

const KEY = "adm-draft:test";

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

  it("compares against the saved base instead of tracking a dirty flag", () => {
    const store = createDraftStore(KEY);
    store.set("item-1", { base: "Love it", value: "Love it" });
    expect(store.getSnapshot()).toEqual({});

    store.set("item-1", { base: "Love it", value: "Love it a lot" });
    expect(store.getSnapshot()["item-1"]).toEqual({
      base: "Love it",
      value: "Love it a lot",
    });
  });

  it("keeps the original base when the field already has a draft", () => {
    const store = createDraftStore(KEY);
    store.set("item-1", { base: "Adoro", value: "Adoro muito" });
    store.set("item-1", { base: "Adoro", value: "Gosto imenso" });
    expect(store.getSnapshot()["item-1"]?.base).toBe("Adoro");
    expect(store.getSnapshot()["item-1"]?.value).toBe("Gosto imenso");
  });

  it("deletes the draft entry on reset of that item", () => {
    const store = createDraftStore(KEY);
    store.set("item-1", { base: "Quiet", value: "Louder" });
    store.reset("item-1");
    expect(store.getSnapshot()).toEqual({});
  });

  it("deletes the entry when markSaved matches the sent text", () => {
    const store = createDraftStore(KEY);
    store.set("item-1", { base: "Love it", value: "Edited" });
    store.markSaved("item-1", "Edited");
    expect(store.getSnapshot()).toEqual({});
  });

  it("keeps text typed during Save and moves the base to the sent copy", () => {
    const store = createDraftStore(KEY);
    store.set("item-1", { base: "Love it", value: "Edited" });
    store.set("item-1", { base: "Love it", value: "Edited more" });
    store.markSaved("item-1", "Edited");
    expect(store.getSnapshot()["item-1"]).toEqual({
      base: "Edited",
      value: "Edited more",
    });
  });

  it("persists only item ids and base or value in sessionStorage", () => {
    const store = createDraftStore(KEY);
    store.set("item-1", { base: "Adoro", value: "Gosto" });
    const raw = sessionStorage.getItem(KEY);
    expect(raw).toBeTruthy();
    expect(raw).not.toMatch(/@|author|email|photo|token/i);
    const parsed = JSON.parse(raw!) as Record<string, unknown>;
    expect(Object.keys(parsed)).toEqual(["item-1"]);
    expect(JSON.stringify(parsed)).toContain("Gosto");
  });

  it("drops invalid stored data silently", () => {
    sessionStorage.setItem(KEY, "{not json");
    const broken = createDraftStore(KEY);
    broken.hydrate();
    expect(broken.getSnapshot()).toEqual({});

    sessionStorage.setItem(KEY, JSON.stringify({ "item-1": { base: 1, value: "x" } }));
    const invalid = createDraftStore(KEY);
    invalid.hydrate();
    expect(invalid.getSnapshot()).toEqual({});
  });

  it("keeps working from memory when storage is unavailable", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    const store = createDraftStore(KEY);
    store.set("item-1", { base: "Love it", value: "Still here" });
    expect(store.getSnapshot()["item-1"]?.value).toBe("Still here");
  });

  it("returns an empty server snapshot", () => {
    const store = createDraftStore(KEY);
    store.set("item-1", { base: "Love it", value: "Edited" });
    expect(store.getServerSnapshot()).toEqual({});
  });
});
