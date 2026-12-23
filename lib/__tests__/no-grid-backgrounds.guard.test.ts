import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Owner rule: no grid backgrounds anywhere, admin included.
const GRID = /1px, transparent 1px|theme-grid|<Background\b/;

describe("no grid backgrounds", () => {
  it("keeps app and components free of grid patterns", () => {
    const offenders = ["app", "components"].flatMap((root) =>
      readdirSync(root, { recursive: true, encoding: "utf8" })
        .filter((file) => /\.(css|tsx?)$/.test(file) && !file.includes("__tests__"))
        .map((file) => path.join(root, file))
        .filter((file) => GRID.test(readFileSync(file, "utf8"))),
    );
    expect(offenders).toEqual([]);
  });
});
