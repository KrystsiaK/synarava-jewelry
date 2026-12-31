"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { AdminIcon, type AdminIconName } from "@/components/admin/shared/admin-icons";
import { useAdminShopifyCheckControls } from "@/components/admin/translations/admin-shopify-check-context";
import { AdminShopifyCheckPanel } from "@/components/admin/translations/admin-shopify-check-panel";
import { AdaptivePopover } from "@/components/ui/adaptive-popover";
import { formatAdminLocalTime } from "@/lib/format/admin-date";
import { sumReconcileProgress } from "@/lib/shopify/catalog-check-progress";
import { isLanguagesMissingReconcileWarning } from "@/lib/shopify/shop-locale-write-gate";
import type { ReconcileRunSummary } from "@/lib/shopify/reconciliation-run";

type Counter = { checked: number; failed: number; total: number };

export type SyncSignalState =
  | { kind: "checking"; label: string; counter?: Counter }
  | { kind: "current"; label: string }
  | { kind: "partial"; label: string; counter: Counter }
  | { kind: "failed"; label: "Check failed" }
  | { kind: "languages-missing"; label: "Languages missing in Shopify" }
  | { kind: "disconnected"; label: "Shopify disconnected" };

const STATE_ICONS: Partial<Record<SyncSignalState["kind"], AdminIconName>> = {
  checking: "arrowsClockwise",
  current: "checkCircle",
  failed: "warningCircle",
  "languages-missing": "translate",
  disconnected: "plugs",
};

function isActiveRunStatus(status: ReconcileRunSummary["status"] | undefined): boolean {
  return status === "QUEUED" || status === "RUNNING";
}

function counterLabel(verb: "Checking" | "Checked", { checked, failed, total }: Counter): string {
  return `${verb} ${checked} of ${total}${failed > 0 ? `, ${failed} failed` : ""}`;
}

/** Pure signal derivation — exported for mutation-proof unit tests. */
export function signalState(
  run: ReconcileRunSummary | null,
  connected: boolean,
  requestError: string | null,
): SyncSignalState {
  if (!connected) {
    return { kind: "disconnected", label: "Shopify disconnected" };
  }
  const progress = run?.progress ?? null;
  const counter = progress ? sumReconcileProgress(progress) : null;
  // Every item was visited and some failed: say how many. A check that broke
  // off, or in which nothing succeeded, stays "Check failed".
  if (
    !requestError && progress && counter && counter.failed > 0 && counter.checked > 0
    && progress.steps.done === progress.steps.total
    && (run?.status === "PARTIAL" || run?.status === "FAILED")
  ) {
    return { kind: "partial", label: counterLabel("Checked", counter), counter };
  }
  // Audit: requestError before the !run branch — a failed first AUTO must not
  // look like an endless "Checking…" and must stay retryable.
  if (requestError || run?.status === "FAILED" || run?.status === "PARTIAL") {
    return { kind: "failed", label: "Check failed" };
  }
  if (run?.status === "SUCCEEDED" && isLanguagesMissingReconcileWarning(run.error)) {
    return { kind: "languages-missing", label: "Languages missing in Shopify" };
  }
  if (!run || isActiveRunStatus(run.status)) {
    return counter
      ? { kind: "checking", label: counterLabel("Checking", counter), counter }
      : { kind: "checking", label: "Checking Shopify…" };
  }
  return {
    kind: "current",
    label: run.completedAt ? `Checked ${formatAdminLocalTime(run.completedAt)}` : "Checked",
  };
}

/** Reason that belongs to the whole check; per-item reasons live in the panel. */
export function syncSignalDetail(
  run: ReconcileRunSummary | null,
  requestError: string | null,
  stateKind: SyncSignalState["kind"],
): string | null {
  if (requestError) return requestError;
  if (stateKind === "failed" || stateKind === "languages-missing") {
    return run?.error ?? null;
  }
  return null;
}

async function readResponse(response: Response) {
  const payload = await response.json().catch(() => ({})) as {
    run?: ReconcileRunSummary | null;
    error?: string;
    alreadyRunning?: boolean;
  };
  if (!response.ok) throw new Error(payload.error || "Shopify check could not be completed.");
  return payload;
}

export function AdminShopifySyncSignal({
  initialRun,
  connected = true,
}: {
  initialRun: ReconcileRunSummary | null;
  /** False when Admin API credentials are missing. */
  connected?: boolean;
}) {
  const router = useRouter();
  const { checkRunning, setCheckRunning } = useAdminShopifyCheckControls();
  const [run, setRun] = useState(initialRun);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [autoChecking, setAutoChecking] = useState(connected);
  const [panelOpen, setPanelOpen] = useState(false);
  const [manualChecking, setManualChecking] = useState(false);
  const [prevConnected, setPrevConnected] = useState(connected);
  const mounted = useRef(true);
  const started = useRef(false);

  if (connected !== prevConnected) {
    setPrevConnected(connected);
    if (!connected) setAutoChecking(false);
  }

  const clientChecking = autoChecking || manualChecking;
  const serverChecking = Boolean(run && isActiveRunStatus(run.status));
  // Do not OR context checkRunning here — that would latch true forever when we publish it.
  const isChecking = connected && !requestError && (clientChecking || serverChecking);
  // The provider also resets the flag on a server refresh, so compare with its value.
  useEffect(() => {
    if (checkRunning !== isChecking) setCheckRunning(isChecking);
  }, [checkRunning, isChecking, setCheckRunning]);

  // Between the click and the first answer `run` is still the previous one:
  // its numbers must not appear as the progress of the new check.
  const activeRun = isChecking && !serverChecking ? null : run;
  const state = signalState(activeRun, connected, requestError);
  const progress = activeRun?.progress ?? null;

  const detail = syncSignalDetail(run, requestError, state.kind);

  const poll = useCallback(async (candidate: ReconcileRunSummary | null) => {
    let current = candidate;
    while (mounted.current && current && isActiveRunStatus(current.status)) {
      await new Promise((resolve) => window.setTimeout(resolve, 1800));
      if (!mounted.current) return current;
      try {
        const payload = await readResponse(await fetch("/admin/api/shopify/reconcile", {
          method: "GET",
          cache: "no-store",
          headers: { Accept: "application/json" },
        }));
        current = payload.run ?? null;
        if (mounted.current) setRun(current);
      } catch (error) {
        // Audit: reset run on poll failure so UI does not stay locked on Checking.
        if (mounted.current) {
          setRun(null);
          setRequestError(error instanceof Error ? error.message : "Shopify check could not be completed.");
        }
        return null;
      }
    }
    return current;
  }, []);

  const performCheck = useCallback(async (trigger: "AUTO" | "MANUAL") => {
    const payload = await readResponse(await fetch("/admin/api/shopify/reconcile", {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ trigger }),
    }));
    if (!mounted.current) return;
    setRequestError(null);
    const next = payload.run ?? null;
    setRun(next);
    await poll(next);
    // Refresh RSC banners / nav counters from the same waterfall result.
    router.refresh();
  }, [poll, router]);

  useEffect(() => {
    mounted.current = true;
    if (!connected) {
      return () => {
        mounted.current = false;
      };
    }
    if (!started.current) {
      started.current = true;
      void performCheck("AUTO")
        .catch((error) => {
          if (mounted.current) {
            setRequestError(error instanceof Error ? error.message : "Shopify check could not be completed.");
            setRun(null);
          }
        })
        .finally(() => {
          if (mounted.current) setAutoChecking(false);
        });
    }
    return () => {
      mounted.current = false;
    };
  }, [connected, performCheck]);

  async function checkNow() {
    if (!connected || state.kind === "checking") return;
    setRequestError(null);
    setManualChecking(true);
    try {
      await performCheck("MANUAL");
    } catch (error) {
      if (mounted.current) {
        setRequestError(error instanceof Error ? error.message : "Shopify check could not be completed.");
        setRun(null);
      }
    } finally {
      if (mounted.current) setManualChecking(false);
    }
  }

  const when = !connected
    ? "Shopify Admin API credentials are not configured."
    : state.kind === "checking"
      ? "Checking now"
      : run?.completedAt
        ? `Last checked ${formatAdminLocalTime(run.completedAt)}`
        : "Not checked yet";
  // The topbar height is a hard budget: anything longer than the chip goes to
  // title/aria and to the panel, never in-flow under the chip.
  const title = detail ?? when;
  const linkAria = [state.label, detail?.replace(/\.$/, ""), "Shopify check details"].filter(Boolean).join(". ");
  // Spoken once per state: the running number changes every two seconds.
  const liveStatus = state.kind === "checking" ? "Checking Shopify…" : detail ? `${state.label}. ${detail}` : state.label;
  const counter = "counter" in state ? state.counter : undefined;
  const icon = STATE_ICONS[state.kind];
  const canCheck = state.kind !== "checking" && state.kind !== "disconnected";

  return (
    <div className="adm-sync-signal" data-state={state.kind} title={title}>
      <AdaptivePopover
        open={panelOpen}
        onOpenChange={setPanelOpen}
        align="end"
        placement="bottom"
        gap={12}
        minWidth={360}
        maxHeight={640}
        viewportPadding={12}
        role="dialog"
        ariaLabel="Shopify check"
        className="adm-check-panel"
        renderTrigger={(trigger) => (
          <button type="button" className="adm-sync-signal__link" aria-label={linkAria} {...trigger}>
            {icon ? (
              <span className="adm-sync-signal__icon">
                <AdminIcon name={icon} size={state.kind === "checking" ? 16 : 19} />
              </span>
            ) : null}
            {counter ? (
              <span className="adm-sync-signal__label">
                <span className="adm-sync-signal__verb">{state.kind === "checking" ? "Checking " : "Checked "}</span>
                <em><strong>{counter.checked}</strong> of {counter.total}</em>
              </span>
            ) : (
              <span className="adm-sync-signal__label">{state.label}</span>
            )}
            {counter && counter.failed > 0 ? (
              <b className="adm-sync-signal__failed">{counter.failed} failed</b>
            ) : null}
            {state.kind === "checking" && progress && progress.steps.total > 0 ? (
              <i
                className="adm-sync-signal__progress"
                style={{ transform: `scaleX(${progress.steps.done / progress.steps.total})` }}
              />
            ) : null}
          </button>
        )}
      >
        <AdminShopifyCheckPanel
          when={when}
          progress={progress}
          detail={detail}
          canCheck={canCheck}
          onCheck={() => void checkNow()}
          onNavigate={() => setPanelOpen(false)}
        />
      </AdaptivePopover>
      {canCheck ? (
        <button
          type="button"
          className="adm-sync-signal__refresh"
          aria-label="Check Shopify sync now"
          onClick={() => void checkNow()}
        >
          <AdminIcon name="arrowsClockwise" size={17} />
        </button>
      ) : null}
      <span className="sr-only" role="status" aria-live="polite">{liveStatus}</span>
    </div>
  );
}
