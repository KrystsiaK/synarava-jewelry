import { describe, expect, it } from "vitest";
import { LIVE_NODE_KEYS } from "@/lib/mission-control/live-snapshot";
import {
  FIX_PROMPT_SAFETY_PREAMBLE,
  getMissionControlWiringConfig,
  getNodeFixConfig,
} from "@/lib/mission-control/wiring";

describe("wiring-config fixHint / fixPrompt", () => {
  const config = getMissionControlWiringConfig();

  it("gives every live node a non-empty fixHint and a fixPrompt with the safety preamble", () => {
    for (const key of LIVE_NODE_KEYS) {
      const fix = getNodeFixConfig(key, config);
      expect(fix, `missing nodes entry for ${key}`).toBeDefined();
      expect(fix!.fixHint.trim().length).toBeGreaterThan(0);
      expect(fix!.fixPrompt, `${key} must have fixPrompt`).toBeTruthy();
      expect(fix!.fixPrompt!.startsWith(FIX_PROMPT_SAFETY_PREAMBLE)).toBe(
        true,
      );
    }
  });

  it("keeps placeholders visibly not wired and without executable guidance", () => {
    for (const node of config.nodes.filter((entry) => entry.kind === "placeholder")) {
      expect(node.fixPrompt).toBeUndefined();
      expect(node.provider).toBeUndefined();
    }
  });

  it("gives every node an about sentence and setup steps for analytics and Telegram", () => {
    for (const node of config.nodes) {
      expect(node.about?.trim().length, `${node.widgetKey} about`).toBeGreaterThan(0);
    }
    const analytics = config.nodes.find((node) => node.widgetKey === "analytics");
    const telegram = config.nodes.find((node) => node.widgetKey === "sku-telegram");
    expect(analytics?.setup?.map((step) => step.envName).filter(Boolean)).toEqual([
      "CLARITY_API_TOKEN",
      "GA_PROPERTY_ID",
      "GA_SERVICE_ACCOUNT_JSON",
    ]);
    expect(telegram?.setup?.map((step) => step.envName).filter(Boolean)).toEqual([
      "TELEGRAM_BOT_TOKEN",
      "TELEGRAM_CHAT_ID",
    ]);
  });
});
