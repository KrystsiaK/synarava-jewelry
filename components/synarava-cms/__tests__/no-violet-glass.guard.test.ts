import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Guard: glass views and the reviews inbox must not keep the old violet palette.
 */
const root = process.cwd();
const SCAN_ROOTS = [
  join(root, "components/synarava-cms/views/glass"),
  join(root, "components/admin/reviews"),
];

const BANNED_HEX = ["#8b5cff", "#7c4dff", "#a596ff", "#2fb8ff", "#7fd3ff"] as const;
const BANNED_RGB = /139\s*,\s*92\s*,\s*255/;

function walk(dir: string, out: string[] = []): string[] {
  if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) return out;
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".git" || name === "__tests__") continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (/\.(css|tsx?|jsx?)$/.test(name)) out.push(full);
  }
  return out;
}

function offendersIn(source: string): string[] {
  const hits: string[] = [];
  const lower = source.toLowerCase();
  for (const hex of BANNED_HEX) {
    if (lower.includes(hex)) hits.push(hex);
  }
  if (BANNED_RGB.test(source)) hits.push("139, 92, 255");
  return hits;
}

describe("no violet glass colours", () => {
  const files = SCAN_ROOTS.flatMap((dir) => walk(dir)).map((full) => ({
    full,
    rel: relative(root, full),
  }));

  it("scans glass views and the reviews inbox", () => {
    expect(files.some((file) => file.rel.startsWith("components/synarava-cms/views/glass/"))).toBe(
      true,
    );
    expect(files.some((file) => file.rel.startsWith("components/admin/reviews/"))).toBe(true);
  });

  it("flags banned violet hex and rgb values, including spaced rgb", () => {
    const probes = [
      "#8b5cff",
      "#7C4DFF",
      "#a596ff",
      "#2fb8ff",
      "#7fd3ff",
      "rgba(139, 92, 255, 0.35)",
      "rgba(139,92,255,0.45)",
      "rgb(139, 92, 255)",
    ];
    for (const probe of probes) {
      expect(offendersIn(probe), probe).not.toEqual([]);
    }
    expect(offendersIn("rgba(226, 85, 12, 0.45)")).toEqual([]);
  });

  it("keeps glass and reviews sources free of the old violet palette", () => {
    const offenders = files.flatMap(({ full, rel }) => {
      const hits = offendersIn(readFileSync(full, "utf8"));
      return hits.map((hit) => `${rel} contains ${hit}`);
    });
    expect(offenders).toEqual([]);
  });
});
