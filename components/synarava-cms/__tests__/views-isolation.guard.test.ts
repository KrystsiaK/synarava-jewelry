import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Guard: presentation under components/synarava-cms/views/** must stay
 * headless-clean — no app/, lib/shopify/, or server-action imports
 * (static `from` or dynamic `import()`).
 */

const root = join(process.cwd());
const viewsRoot = join(root, "components/synarava-cms/views");

const FORBIDDEN_IMPORTS = [
  // Static
  /from\s+["']@\/app\//,
  /from\s+["']@\/lib\/shopify\//,
  /from\s+["']\.\.\/.*app\//,
  /from\s+["']\.\.\/.*lib\/shopify\//,
  /["']use server["']/,
  /Action\s*}\s*from\s+["']@\/app\//,
  // Dynamic import()
  /import\s*\(\s*["']@\/app\//,
  /import\s*\(\s*["']@\/lib\/shopify\//,
  /import\s*\(\s*["']\.\.?\/[^"']*app\//,
  /import\s*\(\s*["']\.\.?\/[^"']*lib\/shopify\//,
];

function walk(dir: string, out: string[] = []): string[] {
  if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) return out;
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".git") continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (/\.(tsx?|jsx?)$/.test(name)) out.push(full);
  }
  return out;
}

describe("synarava-cms views isolation guard", () => {
  const files = walk(viewsRoot).map((full) => ({
    full,
    rel: relative(root, full),
  }));

  it("views directory exists and has at least one module", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it("no file under views/** imports app/, lib/shopify/, or server actions", () => {
    const offenders: string[] = [];
    for (const { full, rel } of files) {
      const source = readFileSync(full, "utf8");
      for (const pattern of FORBIDDEN_IMPORTS) {
        if (pattern.test(source)) {
          offenders.push(`${rel} matches ${pattern}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("flags dynamic import() of app/ or lib/shopify/ the same as static from", () => {
    const probes = [
      'await import("@/app/admin/actions/languages");',
      'void import("@/lib/shopify/catalog-conflict");',
      'const m = await import("../app/admin/actions/languages");',
      'import("../lib/shopify/product-sync");',
    ];
    for (const probe of probes) {
      const hit = FORBIDDEN_IMPORTS.some((pattern) => pattern.test(probe));
      expect(hit, probe).toBe(true);
    }
  });
});
