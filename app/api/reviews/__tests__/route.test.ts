import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  submit: vi.fn(),
  getIp: vi.fn(() => "9.9.9.9"),
}));

vi.mock("@/lib/reviews/submit-with-photos", () => ({
  collectReviewPhotoParts: (fd: FormData) =>
    fd.getAll("photos").filter((part) => part instanceof File),
  submitProductReviewWithPhotos: mocks.submit,
}));
vi.mock("@/lib/security/request-ip", () => ({
  getTrustedClientIp: mocks.getIp,
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
}));

import { POST } from "../route";

describe("POST /api/reviews", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.submit.mockResolvedValue({ notice: "success", average: null, count: 0, reviews: [] });
  });

  it("rejects cross-origin posts without matching Origin/Referer", async () => {
    const request = new Request("http://localhost/api/reviews", {
      method: "POST",
      headers: { host: "shop.example", origin: "https://evil.example" },
      body: new FormData(),
    });
    const res = await POST(request);
    expect(res.status).toBe(403);
    expect(mocks.submit).not.toHaveBeenCalled();
  });

  it("rejects oversized Content-Length before form parse work meaningfully", async () => {
    const request = new Request("http://localhost/api/reviews", {
      method: "POST",
      headers: {
        host: "localhost",
        origin: "http://localhost",
        "content-length": String(20 * 1024 * 1024),
      },
      body: "x",
    });
    const res = await POST(request);
    expect(res.status).toBe(413);
    expect(mocks.submit).not.toHaveBeenCalled();
  });
});
