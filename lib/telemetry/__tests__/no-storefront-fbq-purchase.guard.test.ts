import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Purchase must come from Shopify's Facebook & Instagram app (same pixel),
 * never from the headless storefront fbq('track', 'Purchase', ...).
 */

const SCOPES = ["lib/telemetry", "lib/analytics", "components/privacy", "components/commerce"];

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "__tests__") continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|js|jsx|mjs)$/.test(name)) out.push(full);
  }
  return out;
}

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
}

describe("no storefront fbq Purchase", () => {
  it("never calls fbq track Purchase in storefront telemetry/privacy/commerce code", () => {
    const root = process.cwd();
    const files = SCOPES.flatMap((scope) => walk(join(root, scope)));
    const offenders: string[] = [];

    for (const file of files) {
      const source = stripComments(readFileSync(file, "utf8"));
      if (/fbq\s*\(\s*["']track["']\s*,\s*["']Purchase["']/.test(source)) {
        offenders.push(file);
      }
      if (/["']Purchase["']\s*[,}]/.test(source) && /fbq\s*\(/.test(source) && /META_EVENTS|trackMeta/.test(source)) {
        // META_EVENTS map must not include Purchase either
        if (/Purchase\s*:/.test(source) || /:\s*["']Purchase["']/.test(source)) {
          offenders.push(file);
        }
      }
    }

    expect(offenders).toEqual([]);
  });
});
