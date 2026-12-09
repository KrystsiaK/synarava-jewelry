import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { flattenMessages } from "@/lib/i18n/utils";

const MESSAGES_DIR = path.join(process.cwd(), "messages");

describe("reviews.form.pendingModeration guard", () => {
  it("keeps a non-empty pendingModeration string in every messages/*.json", () => {
    const files = readdirSync(MESSAGES_DIR).filter((name) => name.endsWith(".json"));
    expect(files.length).toBeGreaterThan(0);

    for (const file of files) {
      const catalog = JSON.parse(readFileSync(path.join(MESSAGES_DIR, file), "utf8")) as Record<
        string,
        unknown
      >;
      const flat = flattenMessages(catalog);
      const value = flat["reviews.form.pendingModeration"];
      expect(value?.trim().length, file).toBeGreaterThan(0);
    }
  });
});
