import { describe, it, expect } from "vitest";
import { getThemeColors, isThemePreference, readThemePreference, THEME_COOKIE_NAME, THEME_OPTIONS } from "../theme/shared";

describe("isThemePreference", () => {
  it('returns true for "light"', () => expect(isThemePreference("light")).toBe(true));
  it('returns true for "dark"', () => expect(isThemePreference("dark")).toBe(true));
  it('returns true for "system"', () => expect(isThemePreference("system")).toBe(true));
  it("returns false for an unknown string", () => expect(isThemePreference("blue")).toBe(false));
  it("returns false for undefined", () => expect(isThemePreference(undefined)).toBe(false));
  it("returns false for null", () => expect(isThemePreference(null)).toBe(false));
  it("returns false for empty string", () => expect(isThemePreference("")).toBe(false));
});

describe("constants", () => {
  it("THEME_COOKIE_NAME is synarava-theme", () => {
    expect(THEME_COOKIE_NAME).toBe("synarava-theme");
  });
  it("THEME_OPTIONS contains all three values", () => {
    expect(THEME_OPTIONS).toContain("light");
    expect(THEME_OPTIONS).toContain("dark");
    expect(THEME_OPTIONS).toContain("system");
  });
});

describe("readThemePreference", () => {
  it.each([undefined, null, "", "blue"])("opens the light theme when nothing valid is stored: %s", (value) =>
    expect(readThemePreference(value)).toBe("light"));
  it.each(THEME_OPTIONS)("keeps the stored choice: %s", (value) =>
    expect(readThemePreference(value)).toBe(value));
});

describe("getThemeColors", () => {
  it("follows the device only for the system choice", () => {
    expect(getThemeColors("light")).toEqual([{ color: "#f5f6f8" }]);
    expect(getThemeColors("dark")).toEqual([{ color: "#0d0d0d" }]);
    expect(getThemeColors("system")).toHaveLength(2);
  });
});
