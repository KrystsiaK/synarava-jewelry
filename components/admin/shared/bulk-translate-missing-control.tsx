"use client";

import { useState, useTransition } from "react";

import {
  getBulkTranslateJobAction,
  tickBulkTranslateMissingAction,
} from "@/app/admin/actions/bulk-translate";
import type { BulkTranslateEntityType } from "@/lib/ai/bulk-translate-missing";
import { useAdminToast } from "@/components/admin/shared/admin-toast";
import { AdminButton, AdminSelectField } from "@/components/synarava-cms";

export type BulkTranslateLocaleOption = { code: string; label: string };

/**
 * Admin list action: translate empty locale fields only (never overwrite filled
 * copy; never write localizedHandle). Batched + resumable after interruption.
 */
export function BulkTranslateMissingControl({
  entityType,
  locales,
}: {
  entityType: BulkTranslateEntityType;
  locales: readonly BulkTranslateLocaleOption[];
}) {
  const { pushToast } = useAdminToast();
  const [locale, setLocale] = useState(locales[0]?.code ?? "");
  const [statusLine, setStatusLine] = useState("");
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();

  const options = locales.filter((item) => item.code !== "en");

  async function runBatches(restart: boolean) {
    if (!locale) {
      pushToast({ message: "Pick a language.", tone: "info" });
      return;
    }
    setBusy(true);
    startTransition(async () => {
      try {
        let restartNext = restart;
        for (;;) {
          const result = await tickBulkTranslateMissingAction({
            entityType,
            targetLocale: locale,
            restart: restartNext,
          });
          restartNext = false;
          if (!result.ok) {
            pushToast({ message: result.message, tone: "error" });
            return;
          }
          const { job } = result;
          setStatusLine(
            `${job.status}: ${job.processed} processed · ${job.succeeded} filled · ${job.skipped} skipped · ${job.failed.length} failed`,
          );
          if (job.status === "done" || job.status === "budget_exhausted") {
            pushToast({
              message:
                job.status === "done"
                  ? `Translate missing to ${locale.toUpperCase()} finished.`
                  : "Stopped: monthly AI budget exhausted. Resume later.",
              tone: job.status === "done" ? "success" : "info",
            });
            return;
          }
        }
      } finally {
        setBusy(false);
      }
    });
  }

  function refreshStatus() {
    if (!locale) return;
    startTransition(async () => {
      const result = await getBulkTranslateJobAction({ entityType, targetLocale: locale });
      if (!result.ok) return;
      const { job } = result;
      setStatusLine(
        `${job.status}: ${job.processed} processed · ${job.succeeded} filled · ${job.skipped} skipped · ${job.failed.length} failed`,
      );
    });
  }

  if (options.length === 0) return null;

  return (
    <div
      className="flex flex-wrap items-end gap-2"
      data-testid={`bulk-translate-${entityType.toLowerCase()}`}
    >
      <AdminSelectField
        label="Translate missing to"
        value={locale}
        onChange={(event) => {
          setLocale(event.target.value);
          setStatusLine("");
        }}
      >
        {options.map((item) => (
          <option key={item.code} value={item.code}>
            {item.label}
          </option>
        ))}
      </AdminSelectField>
      <AdminButton
        type="button"
        variant="secondary"
        busy={busy}
        onClick={() => void runBatches(true)}
      >
        Start
      </AdminButton>
      <AdminButton
        type="button"
        variant="ghost"
        busy={busy}
        onClick={() => void runBatches(false)}
      >
        Resume
      </AdminButton>
      <AdminButton type="button" variant="ghost" onClick={refreshStatus}>
        Status
      </AdminButton>
      {statusLine ? (
        <p className="w-full text-xs text-[var(--adm-muted)]" aria-live="polite">
          {statusLine}
        </p>
      ) : null}
    </div>
  );
}
