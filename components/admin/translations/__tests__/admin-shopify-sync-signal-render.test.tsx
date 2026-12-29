/** @vitest-environment jsdom */
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const routerRefresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: routerRefresh }),
}));

import { AdminShopifyCheckProvider } from "@/components/admin/translations/admin-shopify-check-context";
import { AdminShopifySyncSignal } from "@/components/admin/translations/admin-shopify-sync-signal";
import type { ReconcileRunSummary } from "@/lib/shopify/reconciliation-run";

const longError =
  "Missing Shopify permission: read_markets. Enable the scope in the Shopify app and reconnect before marketing locale sync can finish.";

function failedRun(): ReconcileRunSummary {
  return {
    id: "run-fail",
    trigger: "AUTO", // pragma: allowlist secret
    status: "FAILED",
    checkedCount: 0,
    differenceCount: 0,
    error: longError,
    startedAt: "2026-01-01T00:00:00.000Z",
    completedAt: "2026-01-01T00:01:00.000Z",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:01:00.000Z",
  };
}

describe("AdminShopifySyncSignal render", () => {
  beforeEach(() => {
    routerRefresh.mockClear();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ run: failedRun() }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );
  });

  it("puts long error detail in title/aria without an in-flow detail line", async () => {
    const { container } = render(
      <AdminShopifyCheckProvider initialRunning={false}>
        <AdminShopifySyncSignal initialRun={failedRun()} connected />
      </AdminShopifyCheckProvider>,
    );

    expect(container.querySelector(".adm-sync-signal-stack")).toBeNull();
    expect(container.querySelector(".adm-sync-signal__detail")).toBeNull();

    const retry = await screen.findByRole("button", { name: /Check failed/i });
    await waitFor(() => {
      const chip = container.querySelector(".adm-sync-signal");
      expect(chip?.getAttribute("data-state")).toBe("failed");
      expect(chip?.getAttribute("title")).toContain("read_markets");
    });
    expect(retry.getAttribute("aria-label")).toContain("read_markets");
    expect(retry.getAttribute("aria-label")).toMatch(/Retry check/i);
  });

  it("polls GET while the run is RUNNING and refreshes page data when polling ends", async () => {
    const running: ReconcileRunSummary = {
      ...failedRun(),
      id: "run-live",
      status: "RUNNING",
      error: null,
      completedAt: null,
    };
    const succeeded: ReconcileRunSummary = {
      ...failedRun(),
      id: "run-live",
      status: "SUCCEEDED",
      error: null,
    };
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        return new Response(JSON.stringify({ run: running }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ run: succeeded }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AdminShopifyCheckProvider initialRunning={false}>
        <AdminShopifySyncSignal initialRun={null} connected />
      </AdminShopifyCheckProvider>,
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/admin/api/shopify/reconcile",
        expect.objectContaining({ method: "GET" }),
      );
    }, { timeout: 4000 });
    await waitFor(() => {
      expect(routerRefresh).toHaveBeenCalled();
    });
    expect((await screen.findAllByText(/Shopify current/i)).length).toBeGreaterThan(0);
  });
});
