import {
  ANALYTICS_NODE_KEY,
  ANALYTICS_NOT_CONNECTED_MESSAGE,
} from "@/lib/mission-control/analytics/types";
import {
  readMissingEnvNames,
  TELEGRAM_SETUP_ENV_NAMES,
} from "@/lib/mission-control/missing-keys";
import type { ServiceNodeStatusRecord } from "@/lib/mission-control/status";
import type { MissionControlNodeConfig, MissionControlWiringConfig } from "@/lib/mission-control/wiring";

export const TELEGRAM_NODE_KEY = "sku-telegram";
export const SITE_HEALTH_NODE_KEY = "site-health";

export type StatusGroupId = "broken" | "setup" | "working" | "unmeasured";

export type StatusBoardRow = {
  widgetKey: string;
  label: string;
  group: StatusGroupId;
  line: string;
  level: ServiceNodeStatusRecord["level"] | "reference" | "placeholder";
};

export type StatusBoard = {
  groups: Record<StatusGroupId, StatusBoardRow[]>;
  summaryTitle: string;
  summaryDetail: string;
  defaultSelectedKey: string | null;
};

const GROUP_ORDER: StatusGroupId[] = ["broken", "setup", "working", "unmeasured"];

function statusByKey(
  statuses: readonly ServiceNodeStatusRecord[],
): Map<string, ServiceNodeStatusRecord> {
  return new Map(statuses.map((row) => [row.nodeKey, row]));
}

function telegramMissingState(
  siteHealth: ServiceNodeStatusRecord | undefined,
): "unchecked" | "missing" | "ready" {
  const names = readMissingEnvNames(siteHealth?.counters);
  if (names === null) return "unchecked";
  const missingTelegram = names.filter((name) =>
    (TELEGRAM_SETUP_ENV_NAMES as readonly string[]).includes(name),
  );
  return missingTelegram.length > 0 ? "missing" : "ready";
}

function analyticsMissingNames(
  analytics: ServiceNodeStatusRecord | undefined,
): string[] | null {
  return readMissingEnvNames(analytics?.counters);
}

function liveLine(
  node: MissionControlNodeConfig,
  status: ServiceNodeStatusRecord | undefined,
): string {
  if (node.widgetKey === ANALYTICS_NODE_KEY) {
    const missing = analyticsMissingNames(status);
    if (missing === null) return "Not checked";
    if (missing.length > 0) {
      return `Not connected · ${missing.length} ${missing.length === 1 ? "key" : "keys"} missing`;
    }
    if (status?.message === ANALYTICS_NOT_CONNECTED_MESSAGE) {
      return "Not connected";
    }
  }
  const message = status?.message?.trim() ?? "";
  if (message && !/^not set up$/i.test(message)) return message;
  if (!status || status.level === "unknown") return "Not checked";
  return status.level === "ok" ? "Working" : status.level;
}

function classifyLive(
  node: MissionControlNodeConfig,
  status: ServiceNodeStatusRecord | undefined,
): StatusGroupId {
  const missing = readMissingEnvNames(status?.counters);
  if (node.widgetKey === ANALYTICS_NODE_KEY) {
    if (missing === null) return "setup";
    if (missing.length > 0) return "setup";
    if (!status || status.level === "unknown") return "setup";
  } else if (
    missing &&
    missing.some((name) => !(TELEGRAM_SETUP_ENV_NAMES as readonly string[]).includes(name))
  ) {
    return "setup";
  }
  if (!status || status.level === "unknown") return "setup";
  if (status.level === "warn" || status.level === "down") return "broken";
  return "working";
}

function unmeasuredLine(node: MissionControlNodeConfig): string {
  return node.kind === "placeholder" ? "Not built yet" : "Listed on the map only";
}

export function buildStatusBoard(input: {
  config: MissionControlWiringConfig;
  nodeStatuses: readonly ServiceNodeStatusRecord[];
  collectorStale: boolean;
  collectorCheckedAt: Date | null;
}): StatusBoard {
  const statuses = statusByKey(input.nodeStatuses);
  const siteHealth = statuses.get(SITE_HEALTH_NODE_KEY);
  const telegramState = telegramMissingState(siteHealth);
  const groups: Record<StatusGroupId, StatusBoardRow[]> = {
    broken: [],
    setup: [],
    working: [],
    unmeasured: [],
  };

  for (const node of input.config.nodes) {
    const status = statuses.get(node.widgetKey);
    if (node.widgetKey === TELEGRAM_NODE_KEY) {
      const group: StatusGroupId =
        telegramState === "ready" ? "unmeasured" : "setup";
      const line =
        telegramState === "unchecked"
          ? "Not checked"
          : telegramState === "missing"
            ? "Telegram keys missing"
            : unmeasuredLine(node);
      groups[group].push({
        widgetKey: node.widgetKey,
        label: node.label,
        group,
        line,
        level: group === "setup" ? "unknown" : "reference",
      });
      continue;
    }

    if (node.kind === "live") {
      const group = classifyLive(node, status);
      groups[group].push({
        widgetKey: node.widgetKey,
        label: node.label,
        group,
        line: liveLine(node, status),
        level: status?.level ?? "unknown",
      });
      continue;
    }

    groups.unmeasured.push({
      widgetKey: node.widgetKey,
      label: node.label,
      group: "unmeasured",
      line: unmeasuredLine(node),
      level: node.kind === "placeholder" ? "placeholder" : "reference",
    });
  }

  const broken = groups.broken.length;
  const setup = groups.setup.length;
  const workingLabels = groups.working.map((row) => row.label);
  const summary = summarize({
    broken,
    setup,
    collectorStale: input.collectorStale,
    collectorCheckedAt: input.collectorCheckedAt,
    workingLabels,
    setupLabels: groups.setup.map((row) => row.label),
    brokenLabels: groups.broken.map((row) => row.label),
  });

  const defaultSelectedKey =
    groups.broken[0]?.widgetKey ??
    groups.setup[0]?.widgetKey ??
    groups.working[0]?.widgetKey ??
    groups.unmeasured[0]?.widgetKey ??
    null;

  return {
    groups,
    summaryTitle: summary.title,
    summaryDetail: summary.detail,
    defaultSelectedKey,
  };
}

function countPhrase(count: number, singular: string, plural: string): string {
  return count === 1 ? `One ${singular}` : `${count} ${plural}`;
}

function summarize(input: {
  broken: number;
  setup: number;
  collectorStale: boolean;
  collectorCheckedAt: Date | null;
  workingLabels: string[];
  setupLabels: string[];
  brokenLabels: string[];
}): { title: string; detail: string } {
  const neverRan = !input.collectorCheckedAt;
  if (input.broken > 0) {
    return {
      title: `${countPhrase(input.broken, "thing is broken", "things are broken")}.`,
      detail: `${input.brokenLabels.join(", ")} ${input.broken === 1 ? "needs" : "need"} attention.`,
    };
  }
  if (input.collectorStale || neverRan) {
    return {
      title: neverRan
        ? "The checker has never run."
        : "The checker looks stale.",
      detail: "Do not treat this page as an all-clear until a fresh check lands.",
    };
  }
  if (input.setup > 0) {
    const working =
      input.workingLabels.length > 0
        ? `${input.workingLabels.join(", ")} ${input.workingLabels.length === 1 ? "is" : "are"} fine.`
        : "";
    return {
      title: `The shop works. ${countPhrase(input.setup, "thing is not set up", "things are not set up")}.`,
      detail: [working, `${input.setupLabels.join(", ")} still ${input.setup === 1 ? "needs" : "need"} setup.`]
        .filter(Boolean)
        .join(" "),
    };
  }
  return {
    title: "The shop works.",
    detail:
      input.workingLabels.length > 0
        ? `${input.workingLabels.join(", ")} ${input.workingLabels.length === 1 ? "is" : "are"} fine.`
        : "Every measured service is fine.",
  };
}

export function allReachableNodeKeys(board: StatusBoard): string[] {
  return GROUP_ORDER.flatMap((group) =>
    board.groups[group].map((row) => row.widgetKey),
  );
}

export function checkedAgoLabel(
  collectorCheckedAt: Date | null,
  nowMs: number,
): string {
  if (!collectorCheckedAt) return "not checked yet";
  const minutes = Math.max(
    0,
    Math.round((nowMs - collectorCheckedAt.getTime()) / 60_000),
  );
  if (minutes < 1) return "checked just now";
  if (minutes === 1) return "checked 1 minute ago";
  return `checked ${minutes} minutes ago`;
}
