import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  queryRaw: vi.fn(),
  executeRaw: vi.fn(),
  transaction: vi.fn(),
  findMany: vi.fn(),
  adminFindUnique: vi.fn(),
  adminUpdate: vi.fn(),
  loadReconcileSubject: vi.fn(),
  fetchResourceTranslationState: vi.fn(),
  planReconcile: vi.fn(),
  projectRemoteTranslationWithMetadata: vi.fn(),
  getShopifyShopLocalesSnapshot: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    $queryRaw: mocks.queryRaw,
    $executeRaw: mocks.executeRaw,
    $transaction: mocks.transaction,
    shopifyTranslationBinding: { findMany: mocks.findMany },
    adminSession: {
      findUnique: mocks.adminFindUnique,
      update: mocks.adminUpdate,
    },
  },
}));
vi.mock("@/lib/shopify/admin", () => ({ hasShopifyAdminConfig: () => true }));
vi.mock("@/lib/shopify/reconciliation-source", () => ({
  loadReconcileSubject: mocks.loadReconcileSubject,
}));
vi.mock("@/lib/shopify/translations", () => ({
  fetchResourceTranslationState: mocks.fetchResourceTranslationState,
}));
vi.mock("@/lib/shopify/translation-reconciliation", () => ({
  planReconcile: mocks.planReconcile,
  projectRemoteTranslationWithMetadata: mocks.projectRemoteTranslationWithMetadata,
}));
vi.mock("@/lib/shopify/shop-locales-cache", () => ({
  getShopifyShopLocalesSnapshot: mocks.getShopifyShopLocalesSnapshot,
}));
// Two published, non-default locales — proves the reconcile sweep loops
// over every registered target locale, not a hardcoded Portuguese pair.
vi.mock("@/lib/i18n/storefront-locale-cache", () => ({
  getPublishedStorefrontLocales: vi.fn().mockResolvedValue([
    { code: "en", isDefault: true, shopifyLocale: "en" },
    { code: "pt", isDefault: false, shopifyLocale: "pt-PT" },
    { code: "ru", isDefault: false, shopifyLocale: "ru" },
  ]),
}));

import {
  finishCatalogCheckRun,
  hasSessionReconciled,
  markSessionReconciled,
  runTranslationReconciliation,
} from "@/lib/shopify/reconciliation-run";

function runRow(overrides: Partial<Record<string, unknown>> = {}) {
  const now = new Date();
  return {
    id: "run-1",
    trigger: "MANUAL",
    status: "RUNNING",
    checkedCount: 0,
    differenceCount: 0,
    error: null,
    startedAt: now,
    completedAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  // Default: shop has every registry locale — preserves prior full-sweep tests.
  mocks.getShopifyShopLocalesSnapshot.mockResolvedValue({
    shopDomain: "example.myshopify.com",
    locales: [
      { locale: "en", name: "English", primary: true, published: true },
      { locale: "pt-PT", name: "Portuguese", primary: false, published: true },
      { locale: "ru", name: "Russian", primary: false, published: true },
    ],
    localeCodes: ["en", "pt-PT", "ru"],
  });
  // createOrReuseRun's advisory lock uses the interactive-transaction form
  // (a callback); persistDifferences' retire+insert uses the
  // array-of-promises form. Both go through this one $transaction mock.
  mocks.transaction.mockImplementation(async (arg: unknown) =>
    typeof arg === "function"
      ? (arg as (tx: unknown) => unknown)({ $queryRaw: mocks.queryRaw, $executeRaw: mocks.executeRaw })
      : Promise.all(arg as Promise<unknown>[]),
  );
  mocks.executeRaw.mockResolvedValueOnce(undefined); // advisory lock (void-returning, must use $executeRaw)
  mocks.queryRaw
    .mockResolvedValueOnce([]) // no active QUEUED/RUNNING run
    .mockResolvedValueOnce([runRow()]); // runById after insert
});

describe("runTranslationReconciliation", () => {
  it("tells the counter about a binding after its last language, with the language that failed", async () => {
    mocks.findMany.mockResolvedValue([{ id: "b1", entityId: "p1", shopifyResourceId: "gid://1" }]);
    mocks.loadReconcileSubject.mockResolvedValue({ registry: { fields: [] }, local: {}, rootEntityType: "PRODUCT", rootEntityId: "p1", label: "Ring" });
    mocks.fetchResourceTranslationState.mockImplementation(async (_id: string, locale: string) => {
      if (locale === "ru") throw new Error("throttled");
      return { translatableContent: [], translations: [] };
    });
    mocks.projectRemoteTranslationWithMetadata.mockReturnValue({ values: {}, metadata: {} });
    mocks.planReconcile.mockReturnValue({ differences: [] });
    const progress = { fail: vi.fn(), done: vi.fn(), finish: vi.fn(), snapshot: vi.fn() };

    // Attached: the caller owns the run, so the create/read answers queued above stay unused.
    mocks.queryRaw.mockReset().mockResolvedValueOnce([runRow()]);
    mocks.executeRaw.mockReset();

    await runTranslationReconciliation({ trigger: "MANUAL", attachToRunId: "run-1", progress });
    mocks.fetchResourceTranslationState.mockReset();

    expect(progress.fail.mock.calls).toEqual([["b1", "throttled", "ru"]]);
    expect(progress.done.mock.calls).toEqual([["b1"]]);
  });

  it("closes the run as FAILED instead of throwing when a step outside the per-binding loop breaks", async () => {
    mocks.findMany.mockRejectedValue(new Error("connection to database lost"));
    mocks.queryRaw.mockResolvedValueOnce([runRow({ status: "FAILED", error: "connection to database lost" })]); // runById after finishRun

    await expect(runTranslationReconciliation({ trigger: "MANUAL" })).resolves.toMatchObject({
      run: { status: "FAILED", error: "connection to database lost" },
      reused: false,
    });

    // advisory lock + insert (createOrReuseRun) + update (finishRun) — the run must be closed out, not left RUNNING.
    expect(mocks.executeRaw).toHaveBeenCalledTimes(3);
  });

  it("checks one binding independently against every published locale — English plus two non-default ones", async () => {
    mocks.findMany.mockResolvedValue([{
      id: "binding-1",
      shopifyResourceId: "gid://shopify/Product/1",
      entityId: "product-1",
      createdAt: new Date(),
    }]);
    mocks.loadReconcileSubject.mockResolvedValue({
      rootEntityType: "PRODUCT",
      rootEntityId: "product-1",
      label: "Ring",
      registry: { entity: "product", fields: [] },
      local: {},
    });
    mocks.fetchResourceTranslationState.mockResolvedValue({ translatableContent: [], translations: [] });
    mocks.projectRemoteTranslationWithMetadata.mockReturnValue({ values: {}, metadata: {} });
    mocks.planReconcile.mockReturnValue({ differences: [] });
    // Two-way: no ShopifyTranslationSnapshot read between locales.
    mocks.queryRaw
      .mockResolvedValueOnce([runRow({ status: "SUCCEEDED", checkedCount: 3, differenceCount: 0 })]); // runById after finishRun

    const result = await runTranslationReconciliation({ trigger: "MANUAL" });

    expect(result).toMatchObject({
      run: { status: "SUCCEEDED", checkedCount: 3, differenceCount: 0 },
      reused: false,
    });
    expect(mocks.loadReconcileSubject).toHaveBeenCalledTimes(3);
    const checkedLocales = mocks.loadReconcileSubject.mock.calls.map((call) => call[1]);
    expect(checkedLocales.toSorted()).toEqual(["en", "pt-PT", "ru"]);
    expect(mocks.planReconcile).toHaveBeenCalledTimes(3);
    // planReconcile(registry, local, remote, metadata) — no base/snapshot arg.
    for (const call of mocks.planReconcile.mock.calls) {
      expect(call).toHaveLength(4);
    }
    const snapshotQueries = mocks.queryRaw.mock.calls.filter(
      ([query]) => typeof query === "object" && query !== null && "sql" in query
        && String((query as { sql: string }).sql).includes("ShopifyTranslationSnapshot"),
    );
    expect(snapshotQueries).toHaveLength(0);
  });

  function setUpSingleBindingSingleLocaleCheck(differences: Array<Record<string, unknown>>) {
    mocks.findMany.mockResolvedValue([{
      id: "binding-1",
      shopifyResourceId: "gid://shopify/Product/1",
      entityId: "product-1",
      createdAt: new Date(),
    }]);
    mocks.loadReconcileSubject.mockResolvedValue({
      rootEntityType: "PRODUCT",
      rootEntityId: "product-1",
      label: "Ring",
      registry: { entity: "product", fields: [] },
      local: {},
    });
    mocks.fetchResourceTranslationState.mockResolvedValue({ translatableContent: [], translations: [] });
    mocks.projectRemoteTranslationWithMetadata.mockReturnValue({ values: {}, metadata: {} });
    mocks.planReconcile.mockReturnValue({ differences });
  }

  it("retires every unresolved row for the (binding, locale) and inserts the fresh ones in the same transaction — including a field still found different, so resolving the new row can never uncover a stale duplicate", async () => {
    setUpSingleBindingSingleLocaleCheck([{
      fieldKey: "title", fieldLabel: "Title", targetKind: "native", kind: "conflict",
      localValue: "A", shopifyValue: "B",
      localFingerprint: "fp-a", shopifyFingerprint: "fp-b", shopifyUpdatedAt: null, shopifyOutdated: false,
    }]);
    mocks.queryRaw.mockResolvedValueOnce([runRow({ status: "SUCCEEDED", checkedCount: 1, differenceCount: 1 })]); // runById after finishRun

    await runTranslationReconciliation({ trigger: "MANUAL", scope: { locale: "en" } });

    // persistDifferences' one $transaction call is the 2nd (the 1st is
    // createOrReuseRun's advisory lock) and must carry both the retire and
    // the insert together — that's what makes them atomic.
    const [operations] = mocks.transaction.mock.calls[1] as [unknown[]];
    expect(operations).toHaveLength(2);

    const retireCall = mocks.executeRaw.mock.calls.find(
      ([query]) => (query as { sql: string }).sql.includes('UPDATE "ShopifyFieldDivergence"'),
    );
    expect(retireCall).toBeTruthy();
    const [query] = retireCall!;
    // No field-key exclusion: every previously unresolved row for this
    // (binding, locale) is retired, even the field the fresh check still
    // reports as different — a new row for it is inserted right after.
    expect((query as { sql: string }).sql).not.toContain("NOT IN");
    expect((query as { sql: string }).sql).toContain('"bindingId" = ?');
    expect((query as { sql: string }).sql).toContain('"resolvedAt" IS NULL');
    expect((query as { values: unknown[] }).values).toEqual(["binding-1", "en"]);

    const insertCall = mocks.executeRaw.mock.calls.find(
      ([query]) => (query as { sql: string }).sql.includes("INSERT INTO \"ShopifyFieldDivergence\""),
    );
    expect(insertCall).toBeTruthy();

    // Retire must be built (and therefore ordered) before the insert within
    // the transaction's operation list, or the fresh row could be resolved
    // by the same sweep.
    const retireIndex = mocks.executeRaw.mock.calls.indexOf(retireCall!);
    const insertIndex = mocks.executeRaw.mock.calls.indexOf(insertCall!);
    expect(retireIndex).toBeLessThan(insertIndex);
  });

  it("skips registry locales missing from the shop — SUCCEEDED with warning, zero pt-PT fetches", async () => {
    mocks.getShopifyShopLocalesSnapshot.mockResolvedValue({
      shopDomain: "example.myshopify.com",
      locales: [
        { locale: "en", name: "English", primary: true, published: true },
        { locale: "ru", name: "Russian", primary: false, published: true },
      ],
      localeCodes: ["en", "ru"],
    });
    mocks.findMany.mockResolvedValue([{
      id: "binding-1",
      shopifyResourceId: "gid://shopify/Product/1",
      entityId: "product-1",
      createdAt: new Date(),
    }]);
    mocks.loadReconcileSubject.mockResolvedValue({
      rootEntityType: "PRODUCT",
      rootEntityId: "product-1",
      label: "Ring",
      registry: { entity: "product", fields: [] },
      local: {},
    });
    mocks.fetchResourceTranslationState.mockResolvedValue({ translatableContent: [], translations: [] });
    mocks.projectRemoteTranslationWithMetadata.mockReturnValue({ values: {}, metadata: {} });
    mocks.planReconcile.mockReturnValue({ differences: [] });
    const warning =
      "Shopify store example.myshopify.com has locales [en, ru]; registry locales not in shop: [pt-PT]";
    mocks.queryRaw.mockResolvedValueOnce([runRow({
      status: "SUCCEEDED",
      checkedCount: 2,
      differenceCount: 0,
      error: warning,
    })]);

    const result = await runTranslationReconciliation({ trigger: "MANUAL" });

    expect(result).toMatchObject({
      run: { status: "SUCCEEDED", checkedCount: 2, error: warning },
      reused: false,
    });
    const fetchedLocales = mocks.fetchResourceTranslationState.mock.calls.map((call) => call[1]);
    expect(fetchedLocales).not.toContain("pt-PT");
    expect(fetchedLocales.toSorted()).toEqual(["ru", "ru"]); // en reads source via shop-enabled ru
    expect(mocks.loadReconcileSubject.mock.calls.map((call) => call[1]).toSorted()).toEqual(["en", "ru"]);
    // finishRun must persist the warning on SUCCEEDED (not PARTIAL).
    const finishCall = mocks.executeRaw.mock.calls.find(
      ([query]) => typeof query === "object" && query !== null && "sql" in query
        && String((query as { sql: string }).sql).includes('CAST(? AS "ShopifyReconcileStatus")'),
    );
    expect(finishCall).toBeTruthy();
    expect((finishCall as [{ values: unknown[] }])[0].values).toEqual(
      expect.arrayContaining(["SUCCEEDED", 2, 0, warning]),
    );
  });

  it("marks PARTIAL with API error text when a real fetch fails (still skips missing shop locales)", async () => {
    mocks.getShopifyShopLocalesSnapshot.mockResolvedValue({
      shopDomain: "example.myshopify.com",
      locales: [
        { locale: "en", name: "English", primary: true, published: true },
        { locale: "ru", name: "Russian", primary: false, published: true },
      ],
      localeCodes: ["en", "ru"],
    });
    mocks.findMany.mockResolvedValue([{
      id: "binding-1",
      shopifyResourceId: "gid://shopify/Product/1",
      entityId: "product-1",
      createdAt: new Date(),
    }]);
    mocks.loadReconcileSubject.mockResolvedValue({
      rootEntityType: "PRODUCT",
      rootEntityId: "product-1",
      label: "Ring",
      registry: { entity: "product", fields: [] },
      local: {},
    });
    mocks.fetchResourceTranslationState
      .mockResolvedValueOnce({ translatableContent: [], translations: [] }) // en via ru
      .mockRejectedValueOnce(new Error("Shopify Admin API 429: throttled"));
    mocks.projectRemoteTranslationWithMetadata.mockReturnValue({ values: {}, metadata: {} });
    mocks.planReconcile.mockReturnValue({ differences: [] });
    mocks.queryRaw.mockResolvedValueOnce([runRow({
      status: "PARTIAL",
      checkedCount: 1,
      differenceCount: 0,
      error: "1 check could not be completed. product-1 (ru): Shopify Admin API 429: throttled",
    })]);

    const result = await runTranslationReconciliation({ trigger: "MANUAL" });

    expect(result.run?.status).toBe("PARTIAL");
    expect(result.run?.error).toMatch(/could not be completed/);
    expect(result.run?.error).toMatch(/throttled/);
    expect(mocks.fetchResourceTranslationState.mock.calls.map((call) => call[1])).not.toContain("pt-PT");
  });

  it("does not lose existing conflicts when the insert half of persistDifferences fails — retire and insert roll back together", async () => {
    setUpSingleBindingSingleLocaleCheck([{
      fieldKey: "title", fieldLabel: "Title", targetKind: "native", kind: "conflict",
      localValue: "A", shopifyValue: "B",
      localFingerprint: "fp-a", shopifyFingerprint: "fp-b", shopifyUpdatedAt: null, shopifyOutdated: false,
    }]);
    mocks.queryRaw.mockResolvedValueOnce([runRow({
      status: "FAILED", checkedCount: 0, differenceCount: 0,
      error: "1 check could not be completed. product-1 (en): insert failed.",
    })]); // runById after finishRun
    // 1st $transaction call: createOrReuseRun's advisory lock (still the
    // function form). 2nd: persistDifferences' retire+insert batch — reject
    // it exactly like a real Postgres transaction that fails and rolls back
    // every statement in it, including the retire.
    mocks.transaction
      .mockImplementationOnce(async (fn: (tx: unknown) => unknown) => fn({ $queryRaw: mocks.queryRaw, $executeRaw: mocks.executeRaw }))
      .mockImplementationOnce(async () => {
        throw new Error("insert failed.");
      });

    const result = await runTranslationReconciliation({ trigger: "MANUAL", scope: { locale: "en" } });

    // The failure must be visible on the run, not swallowed as a quiet
    // success with the old conflict simply gone.
    expect(result.run).toMatchObject({ status: "FAILED", checkedCount: 0 });
    expect(result.run?.error).toMatch(/insert failed/);
    // Nothing beyond the failed transaction's own retire attempt should
    // have run — in particular, no separate/earlier retire outside of it
    // (which would mean the retire could commit independently of the insert).
    expect(mocks.transaction).toHaveBeenCalledTimes(2);
  });

  it("runs translation checks with concurrency 4 and still heartbeats", async () => {
    const bindings = Array.from({ length: 8 }, (_, index) => ({
      id: `binding-${index + 1}`,
      shopifyResourceId: `gid://shopify/Product/${index + 1}`,
      entityId: `product-${index + 1}`,
      createdAt: new Date(),
    }));
    mocks.findMany.mockResolvedValue(bindings);
    mocks.loadReconcileSubject.mockImplementation(async (binding: { entityId: string }) => ({
      rootEntityType: "PRODUCT",
      rootEntityId: binding.entityId,
      label: binding.entityId,
      registry: { entity: "product", fields: [] },
      local: {},
    }));
    let inFlight = 0;
    let maxInFlight = 0;
    mocks.fetchResourceTranslationState.mockImplementation(async () => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 40));
      inFlight -= 1;
      return { translatableContent: [], translations: [] };
    });
    mocks.projectRemoteTranslationWithMetadata.mockReturnValue({ values: {}, metadata: {} });
    mocks.planReconcile.mockReturnValue({ differences: [] });
    mocks.queryRaw.mockResolvedValueOnce([runRow({ status: "SUCCEEDED", checkedCount: 8, differenceCount: 0 })]);

    await runTranslationReconciliation({ trigger: "MANUAL", scope: { locale: "en" } });

    expect(maxInFlight).toBe(4);
    expect(mocks.fetchResourceTranslationState).toHaveBeenCalledTimes(8);
    const heartbeats = mocks.executeRaw.mock.calls.filter(
      ([query]) => typeof query === "object" && query !== null && "sql" in query
        && String((query as { sql: string }).sql).includes('"updatedAt" = CURRENT_TIMESTAMP')
        && String((query as { sql: string }).sql).includes("QUEUED"),
    );
    expect(heartbeats.length).toBeGreaterThan(0);
  });

  it("logs one line when a run finishes: status, total ms, checked count, first 3 errors", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);
    const startedAt = new Date(Date.now() - 1500);
    mocks.executeRaw.mockResolvedValue(undefined);
    mocks.queryRaw.mockReset();
    mocks.queryRaw.mockResolvedValue([runRow({
      status: "PARTIAL",
      checkedCount: 7,
      differenceCount: 1,
      error: "4 checks could not be completed. a (en): one. b (en): two. c (en): three. d (en): four.",
      startedAt,
      completedAt: new Date(),
    })]);

    await finishCatalogCheckRun("run-1", {
      status: "PARTIAL",
      checkedCount: 7,
      differenceCount: 1,
      error: "4 checks could not be completed. a (en): one. b (en): two. c (en): three. d (en): four.",
    });

    expect(info).toHaveBeenCalledTimes(1);
    const logged = JSON.parse(String(info.mock.calls[0]?.[0])) as {
      status: string;
      totalMs: number;
      checkedCount: number;
      errors: string[];
    };
    expect(logged.status).toBe("PARTIAL");
    expect(logged.checkedCount).toBe(7);
    expect(logged.totalMs).toBeGreaterThanOrEqual(0);
    expect(logged.errors).toHaveLength(3);
    info.mockRestore();
  });
});

describe("session reconcile markers", () => {
  // AdminSession.id is UUID in Postgres; these helpers must use the typed
  // client (not $queryRaw text binds) or AUTO reconcile 500s with uuid=text.
  it("reads lastShopifyReconcileAt through adminSession.findUnique", async () => {
    mocks.adminFindUnique.mockResolvedValue({ lastShopifyReconcileAt: new Date() });
    await expect(hasSessionReconciled("11111111-1111-4111-8111-111111111111")).resolves.toBe(true);
    expect(mocks.adminFindUnique).toHaveBeenCalledWith({
      where: { id: "11111111-1111-4111-8111-111111111111" },
      select: { lastShopifyReconcileAt: true },
    });
    expect(mocks.queryRaw).not.toHaveBeenCalled();
  });

  it("writes lastShopifyReconcileAt through adminSession.update", async () => {
    mocks.adminUpdate.mockResolvedValue({});
    await markSessionReconciled("11111111-1111-4111-8111-111111111111");
    expect(mocks.adminUpdate).toHaveBeenCalledWith({
      where: { id: "11111111-1111-4111-8111-111111111111" },
      data: { lastShopifyReconcileAt: expect.any(Date) },
    });
    expect(mocks.executeRaw).not.toHaveBeenCalled();
  });
});
