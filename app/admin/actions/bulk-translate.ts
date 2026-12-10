"use server";

import { requireAdminSession } from "@/lib/auth/admin-session";
import {
  getBulkTranslateJob,
  tickBulkTranslateMissing,
} from "@/lib/admin/bulk-translate-run";
import type {
  BulkTranslateEntityType,
  BulkTranslateJobState,
} from "@/lib/ai/bulk-translate-missing";

export type BulkTranslateActionResult =
  | { ok: true; job: BulkTranslateJobState }
  | { ok: false; message: string };

function isNextRedirectError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const digest = (error as { digest?: unknown }).digest;
  return typeof digest === "string" && digest.startsWith("NEXT_REDIRECT");
}

export async function tickBulkTranslateMissingAction(input: {
  entityType: BulkTranslateEntityType;
  targetLocale: string;
  restart?: boolean;
}): Promise<BulkTranslateActionResult> {
  let session: { username: string; sessionId: string };
  try {
    session = await requireAdminSession();
  } catch (error) {
    if (isNextRedirectError(error) || error instanceof Error) {
      return { ok: false, message: "Admin session required" };
    }
    return { ok: false, message: "Admin session required" };
  }

  const result = await tickBulkTranslateMissing({
    entityType: input.entityType,
    targetLocale: input.targetLocale,
    restart: input.restart,
    actor: { username: session.username, sessionId: session.sessionId },
  });
  if (!result.ok) return { ok: false, message: result.message };
  return { ok: true, job: result.job };
}

export async function getBulkTranslateJobAction(input: {
  entityType: BulkTranslateEntityType;
  targetLocale: string;
}): Promise<BulkTranslateActionResult> {
  try {
    await requireAdminSession();
  } catch {
    return { ok: false, message: "Admin session required" };
  }
  const job = await getBulkTranslateJob(input.entityType, input.targetLocale);
  return { ok: true, job };
}
