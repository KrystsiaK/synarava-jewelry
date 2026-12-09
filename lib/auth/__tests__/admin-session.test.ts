import { hashPassword } from "@/lib/auth/password";

type AdminEnv = {
  ADMIN_USERNAME?: string;
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD?: string;
  ADMIN_PASSWORD_HASH?: string;
  ADMIN_SESSION_SECRET?: string;
};

function createCookieStoreMock() {
  return {
    get: vi.fn(),
    set: vi.fn(),
  };
}

async function loadAdminSession(
  env: AdminEnv,
  nodeEnv = "test",
  cookieStore = createCookieStoreMock(),
  headerStore: { get: (name: string) => string | null } = { get: () => null },
) {
  vi.resetModules();
  vi.stubEnv("NODE_ENV", nodeEnv);
  vi.doMock("next/headers", () => ({
    cookies: vi.fn(async () => cookieStore),
    headers: vi.fn(async () => headerStore),
  }));
  vi.doMock("next/navigation", () => ({
    redirect: vi.fn((url: string) => {
      throw Object.assign(new Error("NEXT_REDIRECT"), { digest: `NEXT_REDIRECT;${url}`, url });
    }),
  }));
  vi.doMock("@/lib/env", () => ({
    env,
  }));

  return {
    adminSession: await import("@/lib/auth/admin-session"),
    cookieStore,
  };
}

describe("admin session credentials", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
    vi.doUnmock("next/headers");
    vi.doUnmock("next/navigation");
    vi.doUnmock("@/lib/env");
  });

  it("accepts ADMIN_USERNAME with ADMIN_PASSWORD_HASH", async () => {
    const { adminSession } = await loadAdminSession({
      ADMIN_USERNAME: "studio",
      ADMIN_PASSWORD_HASH: hashPassword("correct-password"),
      ADMIN_SESSION_SECRET: "test-admin-secret",
    });

    expect(adminSession.isAdminAuthConfigured()).toBe(true);
    expect(adminSession.verifyAdminCredentials("studio", "correct-password")).toBe(true);
  });

  it("rejects incorrect username or password", async () => {
    const { adminSession } = await loadAdminSession({
      ADMIN_USERNAME: "studio",
      ADMIN_PASSWORD_HASH: hashPassword("correct-password"),
      ADMIN_SESSION_SECRET: "test-admin-secret",
    });

    expect(adminSession.verifyAdminCredentials("other", "correct-password")).toBe(false);
    expect(adminSession.verifyAdminCredentials("studio", "wrong-password")).toBe(false);
  });

  it("uses legacy ADMIN_EMAIL and ADMIN_PASSWORD only outside production", async () => {
    const { adminSession } = await loadAdminSession({
      ADMIN_EMAIL: "admin@example.com",
      ADMIN_PASSWORD: "dev-password",
      ADMIN_SESSION_SECRET: "test-admin-secret",
    });

    expect(adminSession.isAdminAuthConfigured()).toBe(true);
    expect(adminSession.verifyAdminCredentials("admin@example.com", "dev-password")).toBe(true);
  });

  it("does not accept legacy ADMIN_PASSWORD in production", async () => {
    const { adminSession } = await loadAdminSession(
      {
        ADMIN_EMAIL: "admin@example.com",
        ADMIN_PASSWORD: "dev-password",
        ADMIN_SESSION_SECRET: "test-admin-secret",
      },
      "production",
    );

    expect(adminSession.isAdminAuthConfigured()).toBe(false);
    expect(adminSession.verifyAdminCredentials("admin@example.com", "dev-password")).toBe(false);
  });

  it("reports missing credentials as not configured", async () => {
    const { adminSession } = await loadAdminSession({
      ADMIN_SESSION_SECRET: "test-admin-secret",
    });

    expect(adminSession.isAdminAuthConfigured()).toBe(false);
  });

  it("only accepts redirects within the /admin route boundary", async () => {
    const { adminSession } = await loadAdminSession({
      ADMIN_USERNAME: "studio",
      ADMIN_PASSWORD_HASH: hashPassword("correct-password"),
      ADMIN_SESSION_SECRET: "test-admin-secret",
    });

    expect(adminSession.getSafeAdminRedirect("/admin/products?tab=drafts")).toBe(
      "/admin/products?tab=drafts",
    );
    expect(adminSession.getSafeAdminRedirect("/administrator")).toBe("/admin");
    expect(adminSession.getSafeAdminRedirect("/admin-login")).toBe("/admin");
    expect(adminSession.getSafeAdminRedirect("/admin/login?redirectTo=/admin/products")).toBe(
      "/admin",
    );
  });

  it("requireAdminSession remembers the request path from proxy headers", async () => {
    const cookieStore = createCookieStoreMock();
    cookieStore.get.mockReturnValue(undefined);
    const { adminSession } = await loadAdminSession(
      {
        ADMIN_USERNAME: "studio",
        ADMIN_PASSWORD_HASH: hashPassword("correct-password"),
        ADMIN_SESSION_SECRET: "test-admin-secret",
      },
      "test",
      cookieStore,
      {
        get: (name: string) => {
          if (name === "x-pathname") return "/admin/collections/new";
          if (name === "x-search") return "?focus=title";
          return null;
        },
      },
    );

    await expect(adminSession.requireAdminSession()).rejects.toMatchObject({
      url: "/admin/login?redirectTo=%2Fadmin%2Fcollections%2Fnew%3Ffocus%3Dtitle",
    });
    expect(cookieStore.set).toHaveBeenCalledWith(
      "synarava-admin-return-to",
      "/admin/collections/new?focus=title",
      expect.objectContaining({ path: "/admin", httpOnly: true }),
    );
  });

  it("expires the admin cookie on / and clears the legacy /admin path", async () => {
    const { adminSession, cookieStore } = await loadAdminSession({
      ADMIN_USERNAME: "studio",
      ADMIN_PASSWORD_HASH: hashPassword("correct-password"),
      ADMIN_SESSION_SECRET: "test-admin-secret",
    });

    await adminSession.clearAdminSession();

    expect(cookieStore.set).toHaveBeenCalledWith(
      "synarava-admin-session",
      "",
      expect.objectContaining({
        path: "/",
        maxAge: 0,
        expires: new Date(0),
      }),
    );
    expect(cookieStore.set).toHaveBeenCalledWith(
      "synarava-admin-session",
      "",
      expect.objectContaining({
        path: "/admin",
        maxAge: 0,
        expires: new Date(0),
      }),
    );
  });
});
