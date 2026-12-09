import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Security review: admin session cookie must stay scoped to `/admin`
 * so it is never sent to public `/media/*` routes.
 */
describe("admin session cookie path (review photos)", () => {
  it("keeps create/clear cookie path at /admin (no root /)", () => {
    const source = readFileSync(
      path.join(process.cwd(), "lib/auth/admin-session.ts"),
      "utf8",
    );
    expect(source).toContain('path: "/admin"');
    expect(source).not.toMatch(/ADMIN_SESSION_COOKIE_PATH\s*=\s*"\/"/);
    expect(source).not.toMatch(/path:\s*ADMIN_SESSION_COOKIE_PATH/);
  });
});
