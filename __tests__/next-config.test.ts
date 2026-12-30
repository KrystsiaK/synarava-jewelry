import { findClosestQuality } from "next/dist/shared/lib/find-closest-quality";

describe("Next.js deployment identity", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("uses the Railway commit SHA that produced the build", async () => {
    vi.stubEnv("RAILWAY_GIT_COMMIT_SHA", "commit-sha-123");
    vi.stubEnv("RAILWAY_DEPLOYMENT_ID", "deployment-456");

    const { default: config } = await import("@/next.config");

    expect(config.deploymentId).toBe("commit-sha-123");
  });

  it("falls back to the Railway deployment ID outside a Git-triggered build", async () => {
    vi.stubEnv("RAILWAY_GIT_COMMIT_SHA", "");
    vi.stubEnv("RAILWAY_DEPLOYMENT_ID", "deployment-456");

    const { default: config } = await import("@/next.config");

    expect(config.deploymentId).toBe("deployment-456");
  });

  it("keeps proxy body buffering aligned with Server Action uploads", async () => {
    const { default: config } = await import("@/next.config");

    expect(config.experimental?.proxyClientMaxBodySize).toBe("12mb");
    expect(config.experimental?.serverActions?.bodySizeLimit).toBe("12mb");
  });

  it("caps the on-disk image cache that Railway bills as memory", async () => {
    const { default: config } = await import("@/next.config");

    expect(config.images?.maximumDiskCacheSize).toBe(200_000_000);
  });

  it("delivers every image at one quality that hides WebP blocks on skin", async () => {
    const { default: config } = await import("@/next.config");

    expect(config.images?.qualities).toEqual([85]);
    // What next/image requests when a component passes no quality, or an old one.
    const images = { qualities: config.images?.qualities } as Parameters<typeof findClosestQuality>[1];
    expect(findClosestQuality(undefined, images)).toBe(85);
    expect(findClosestQuality(75, images)).toBe(85);
  });

  it("adds an X-Robots-Tag guard to Railway staging", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RAILWAY_ENVIRONMENT_NAME", "staging");
    const { default: config } = await import("@/next.config");

    const rules = await config.headers?.();
    expect(rules?.[0]?.headers).toContainEqual({
      key: "X-Robots-Tag",
      value: "noindex, nofollow, noarchive",
    });
  });

  it("does not send a noindex header from Railway production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RAILWAY_ENVIRONMENT_NAME", "production");
    const { default: config } = await import("@/next.config");

    const rules = await config.headers?.();
    expect(rules?.[0]?.headers).not.toContainEqual(expect.objectContaining({
      key: "X-Robots-Tag",
    }));
  });

  it("does not define print/QR short-link redirects (proxy owns them)", async () => {
    const { default: config } = await import("@/next.config");

    const rules = (await config.redirects?.()) ?? [];
    // Short links live in proxy.ts so Accept-Language can pick a locale in one hop.
    const sources = rules.map((rule) => rule.source);
    for (const path of ["/ig", "/gift", "/gift/box", "/gift/card"]) {
      expect(sources).not.toContain(path);
    }
  });
});
