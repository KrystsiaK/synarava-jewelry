import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentAdminSession: vi.fn(),
  runCatalogConflictCheck: vi.fn(),
  beginCatalogCheckRun: vi.fn(),
  finishCatalogCheckRun: vi.fn(),
  getLatestReconcileRun: vi.fn(),
  hasSessionReconciled: vi.fn(),
  markSessionReconciled: vi.fn(),
  runTranslationReconciliation: vi.fn(),
  getLatestEntityReconcileState: vi.fn(),
  getPublishedStorefrontLocales: vi.fn(async () => []),
  after: vi.fn(),
}));

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return { ...actual, after: mocks.after };
});
vi.mock("@/lib/auth/admin-session", () => ({
  getCurrentAdminSession: mocks.getCurrentAdminSession,
}));
vi.mock("@/lib/shopify/catalog-conflict-signals-server", () => ({
  runCatalogConflictCheck: mocks.runCatalogConflictCheck,
}));
vi.mock("@/lib/shopify/reconciliation-run", () => ({
  beginCatalogCheckRun: mocks.beginCatalogCheckRun,
  finishCatalogCheckRun: mocks.finishCatalogCheckRun,
  getLatestReconcileRun: mocks.getLatestReconcileRun,
  hasSessionReconciled: mocks.hasSessionReconciled,
  markSessionReconciled: mocks.markSessionReconciled,
  runTranslationReconciliation: mocks.runTranslationReconciliation,
  getLatestEntityReconcileState: mocks.getLatestEntityReconcileState,
}));
vi.mock("@/lib/i18n/storefront-locale-cache", () => ({
  getPublishedStorefrontLocales: mocks.getPublishedStorefrontLocales,
}));
vi.mock("@/lib/sync", () => ({
  selectAdminNavSyncCounts: () => ({ products: 0, collections: 0 }),
}));

import { POST } from "../route";

const runningRun = {
  id: "run-1",
  trigger: "MANUAL",
  status: "RUNNING",
  checkedCount: 0,
  differenceCount: 0,
  error: null,
  startedAt: "2026-12-29T10:16:00.000Z",
  completedAt: null,
  createdAt: "2026-12-29T10:16:00.000Z",
  updatedAt: "2026-12-29T10:16:00.000Z",
};

function postRequest(trigger: "AUTO" | "MANUAL" = "MANUAL") { // pragma: allowlist secret
  return new NextRequest("http://localhost/admin/api/shopify/reconcile", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ trigger }),
  });
}

describe("POST /admin/api/shopify/reconcile full catalog check", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCurrentAdminSession.mockResolvedValue({
      sessionId: "11111111-1111-4111-8111-111111111111",
      username: "admin",
    });
    mocks.hasSessionReconciled.mockResolvedValue(false);
    mocks.beginCatalogCheckRun.mockResolvedValue({ status: "started", run: runningRun });
    mocks.getLatestReconcileRun.mockResolvedValue(runningRun);
    mocks.finishCatalogCheckRun.mockResolvedValue({ ...runningRun, status: "FAILED" });
    mocks.runCatalogConflictCheck.mockResolvedValue({
      warning: undefined,
      alreadyRunning: false,
      result: { entities: [] },
    });
  });

  it("returns the RUNNING run before the catalog check finishes", async () => {
    let releaseCheck: (() => void) | undefined;
    const checkGate = new Promise<void>((resolve) => {
      releaseCheck = resolve;
    });
    let checkFinished = false;
    mocks.runCatalogConflictCheck.mockImplementation(async () => {
      await checkGate;
      checkFinished = true;
      return { warning: undefined, alreadyRunning: false, result: { entities: [] } };
    });

    const response = await POST(postRequest("MANUAL"));
    const payload = await response.json() as { run?: { status?: string; id?: string } };

    expect(response.status).toBe(200);
    expect(payload.run).toMatchObject({ id: "run-1", status: "RUNNING" });
    expect(checkFinished).toBe(false);
    expect(mocks.after).toHaveBeenCalledTimes(1);
    expect(mocks.runCatalogConflictCheck).not.toHaveBeenCalled();

    const scheduled = mocks.after.mock.calls[0]?.[0] as () => Promise<void>;
    const background = scheduled();
    await vi.waitFor(() => {
      expect(mocks.runCatalogConflictCheck).toHaveBeenCalledWith("admin", { trigger: "MANUAL" });
    });
    expect(checkFinished).toBe(false);

    releaseCheck?.();
    await background;
    expect(checkFinished).toBe(true);
  });

  it("does not start a second catalog check when a run is already RUNNING", async () => {
    mocks.beginCatalogCheckRun.mockResolvedValue({
      status: "already_running",
      run: runningRun,
    });

    const response = await POST(postRequest("MANUAL"));
    const payload = await response.json() as { alreadyRunning?: boolean; run?: { id?: string } };

    expect(payload.alreadyRunning).toBe(true);
    expect(payload.run?.id).toBe("run-1");
    expect(mocks.after).not.toHaveBeenCalled();
    expect(mocks.runCatalogConflictCheck).not.toHaveBeenCalled();
  });
});
