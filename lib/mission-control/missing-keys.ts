/** Collector-only env names stored on status rows. Never values. */
export const MISSING_ENV_COUNTER_KEY = "missingEnv";

export const ANALYTICS_SETUP_ENV_NAMES = [
  "CLARITY_API_TOKEN",
  "GA_PROPERTY_ID",
  "GA_SERVICE_ACCOUNT_JSON",
] as const;

export const TELEGRAM_SETUP_ENV_NAMES = [
  "TELEGRAM_BOT_TOKEN",
  "TELEGRAM_CHAT_ID",
] as const;

export type AnalyticsSetupEnvName = (typeof ANALYTICS_SETUP_ENV_NAMES)[number];
export type TelegramSetupEnvName = (typeof TELEGRAM_SETUP_ENV_NAMES)[number];

const HIDDEN_COUNTER_KEYS: ReadonlySet<string> = new Set([
  "analytics",
  "reportMarkdown",
  MISSING_ENV_COUNTER_KEY,
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/** Names of unset variables. Never copies a value or a fragment of a value. */
export function missingEnvNames(
  env: Record<string, string | null | undefined>,
  names: readonly string[],
): string[] {
  return names.filter((name) => !String(env[name] ?? "").trim());
}

/**
 * Attach missing variable NAMES to counters.
 * Values from `env` are never written.
 */
export function withMissingEnvCounters(
  counters: unknown,
  missingNames: readonly string[],
): Record<string, unknown> & { missingEnv: string[] } {
  const base = isRecord(counters) ? { ...counters } : {};
  return { ...base, [MISSING_ENV_COUNTER_KEY]: [...missingNames] };
}

/** Null when the collector has never stored missing-key names. */
export function readMissingEnvNames(counters: unknown): string[] | null {
  if (!isRecord(counters)) return null;
  if (!(MISSING_ENV_COUNTER_KEY in counters)) return null;
  const value = counters[MISSING_ENV_COUNTER_KEY];
  if (!Array.isArray(value)) return null;
  return value.filter((item): item is string => typeof item === "string");
}

export function publicCounterEntries(
  counters: unknown,
): [string, string][] {
  if (!isRecord(counters)) return [];
  return Object.entries(counters)
    .filter(([key]) => !HIDDEN_COUNTER_KEYS.has(key))
    .map(([key, item]) => [
      key,
      typeof item === "string" ? item : JSON.stringify(item),
    ]);
}

export function countersContainSecretValue(
  counters: unknown,
  secretValues: readonly string[],
): boolean {
  const serialized = JSON.stringify(counters ?? null);
  return secretValues.some(
    (value) => value.length > 0 && serialized.includes(value),
  );
}
