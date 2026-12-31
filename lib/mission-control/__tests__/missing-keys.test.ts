import { describe, expect, it } from "vitest";
import {
  ANALYTICS_SETUP_ENV_NAMES,
  TELEGRAM_SETUP_ENV_NAMES,
  countersContainSecretValue,
  missingEnvNames,
  publicCounterEntries,
  readMissingEnvNames,
  withMissingEnvCounters,
} from "@/lib/mission-control/missing-keys";

const SECRETS = [
  "clarity-secret-value",
  "123456789",
  '{"private_key":"ga-secret"}',
  "telegram-bot-secret",
  "-100123",
];

describe("Mission Control missing env names", () => {
  it("records only unset names and never copies values", () => {
    const env = {
      CLARITY_API_TOKEN: "",
      GA_PROPERTY_ID: "123456789",
      GA_SERVICE_ACCOUNT_JSON: '{"private_key":"ga-secret"}',
      TELEGRAM_BOT_TOKEN: "telegram-bot-secret",
      TELEGRAM_CHAT_ID: null,
    };
    expect(missingEnvNames(env, ANALYTICS_SETUP_ENV_NAMES)).toEqual([
      "CLARITY_API_TOKEN",
    ]);
    expect(missingEnvNames(env, TELEGRAM_SETUP_ENV_NAMES)).toEqual([
      "TELEGRAM_CHAT_ID",
    ]);

    const counters = withMissingEnvCounters(
      { latencyMs: 12 },
      missingEnvNames(env, TELEGRAM_SETUP_ENV_NAMES),
    );
    expect(counters.missingEnv).toEqual(["TELEGRAM_CHAT_ID"]);
    expect(countersContainSecretValue(counters, SECRETS)).toBe(false);
    expect(JSON.stringify(counters)).not.toContain("telegram-bot-secret");
  });

  it("treats absent missingEnv as not checked and hides names from the counters grid", () => {
    expect(readMissingEnvNames(null)).toBeNull();
    expect(readMissingEnvNames({ latencyMs: 4 })).toBeNull();
    expect(readMissingEnvNames({ missingEnv: ["CLARITY_API_TOKEN"] })).toEqual([
      "CLARITY_API_TOKEN",
    ]);
    expect(
      publicCounterEntries({
        latencyMs: 4,
        missingEnv: ["CLARITY_API_TOKEN"],
        analytics: { connection: "not_connected" },
        reportMarkdown: "# secret report",
      }),
    ).toEqual([["latencyMs", "4"]]);
  });
});
