import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const ALLOWED = new Set([
  "components/admin/products/use-unsaved-leave-guard.tsx",
  "components/admin/shared/use-draft-autosave.ts", // pragma: allowlist secret
  "components/admin/shared/use-unsaved-changes-guard.tsx",
]);

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "__tests__") continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(tsx?|jsx?)$/.test(name)) out.push(full);
  }
  return out;
}

describe("beforeunload guard", () => {
  it("only the leave guards and draft autosave register beforeunload", () => { // pragma: allowlist secret
    const root = process.cwd();
    const files = [
      ...walk(join(root, "components/admin")),
      ...walk(join(root, "app/admin")),
      ...walk(join(root, "lib/admin")),
    ];
    const offenders = files
      .filter((file) => readFileSync(file, "utf8").includes("beforeunload"))
      .map((file) => relative(root, file).replaceAll("\\", "/"))
      .filter((file) => !ALLOWED.has(file));
    expect(offenders).toEqual([]);
  });
});
