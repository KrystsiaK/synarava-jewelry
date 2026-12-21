import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Guard: storefront/admin application code must not hard-code the bootstrap
 * locale triad as an allowlist. Languages come from StorefrontLocale (ADR-0007).
 * Allowed: BOOTSTRAP_* constants, this test, and other tests.
 */

const root = process.cwd();

const SCAN_ROOTS = ["lib", "app", "components"] as const;
const SOURCE_EXTENSIONS = new Set([".ts", ".tsx", ".mjs", ".js"]);

const ARRAY_LITERAL = /\[["']en["']\s*,\s*["']pt["']\s*,\s*["']ru["']\]/;
const UNION_LITERAL = /["']en["']\s*\|\s*["']pt["']\s*\|\s*["']ru["']/;

function isTestPath(rel: string): boolean {
  return (
    rel.includes("/__tests__/")
    || rel.endsWith(".test.ts")
    || rel.endsWith(".test.tsx")
    || rel.endsWith(".test.mjs")
    || rel.endsWith(".spec.ts")
    || rel.endsWith(".spec.tsx")
    || rel.endsWith(".stories.tsx")
    || rel.endsWith(".stories.ts")
  );
}

/** Lines that define BOOTSTRAP_* (allowed shipped seed), not a consumer allowlist. */
function isBootstrapDefinition(line: string): boolean {
  return /BOOTSTRAP_(?:LOCALES|SEGMENTS|CODES)\b/.test(line);
}

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (
      entry === "node_modules"
      || entry === ".git"
      || entry === "graphify-out"
      || entry === "coverage"
      || entry === ".next"
    ) {
      continue;
    }
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else {
      const rel = relative(root, full).replaceAll("\\", "/");
      const ext = rel.slice(rel.lastIndexOf("."));
      if (SOURCE_EXTENSIONS.has(ext)) out.push(rel);
    }
  }
  return out;
}

function findViolations(rel: string): string[] {
  if (isTestPath(rel)) return [];
  const text = readFileSync(join(root, rel), "utf8");
  const hits: string[] = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    if (isBootstrapDefinition(line)) continue;
    if (ARRAY_LITERAL.test(line) || UNION_LITERAL.test(line)) {
      hits.push(`${rel}:${i + 1}: ${line.trim()}`);
    }
  }
  // Multi-line unions / arrays spanning a few lines
  if (ARRAY_LITERAL.test(text) || UNION_LITERAL.test(text)) {
    // Already captured per-line when possible; catch compacted multi-line forms
    const compacted = text.replace(/\s+/g, " ");
    if (
      (ARRAY_LITERAL.test(compacted) || UNION_LITERAL.test(compacted))
      && hits.length === 0
      && !/BOOTSTRAP_(?:LOCALES|SEGMENTS)/.test(compacted)
    ) {
      hits.push(`${rel}: (multi-line) hardcoded en/pt/ru list`);
    }
  }
  return hits;
}

describe("no hardcoded en/pt/ru locale allowlists", () => {
  it("keeps lib/app/components free of literal en/pt/ru lists outside BOOTSTRAP", () => {
    const files = SCAN_ROOTS.flatMap((dir) => walk(join(root, dir)));
    const violations = files.flatMap(findViolations);
    expect(violations, violations.join("\n")).toEqual([]);
  });
});
