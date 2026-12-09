import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  getSession: vi.fn(),
  getProfile: vi.fn(),
  s3Send: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: { productReviewPhoto: { findUnique: mocks.findUnique } },
}));
vi.mock("@/lib/shopify/customer-account/session", () => ({
  getShopifyCustomerSession: mocks.getSession,
}));
vi.mock("@/lib/shopify/customer-account/api", () => ({
  getShopifyCustomerProfile: mocks.getProfile,
}));
vi.mock("@/lib/s3", () => ({
  getS3: () => ({ send: mocks.s3Send }),
  getS3Bucket: () => "bucket",
}));

import { GET } from "../route";

describe("GET /account/review-photo/[photoId]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.s3Send.mockResolvedValue({
      Body: { transformToWebStream: () => new ReadableStream() },
      ContentLength: 12,
    });
    mocks.findUnique.mockResolvedValue({
      storageKey: "reviews/rev1/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.webp",
      review: { status: "PENDING", authorEmail: "ana@example.com" },
    });
  });

  it("returns 404 for anonymous visitors", async () => {
    mocks.getSession.mockResolvedValue(null);
    const res = await GET(new Request("http://localhost/account/review-photo/clxxxxxxxx"), {
      params: Promise.resolve({ photoId: "clxxxxxxxx" }),
    });
    expect(res.status).toBe(404);
    expect(mocks.s3Send).not.toHaveBeenCalled();
  });

  it("returns 404 for a different customer", async () => {
    mocks.getSession.mockResolvedValue({ id: "s1" });
    mocks.getProfile.mockResolvedValue({
      emailAddress: { emailAddress: "other@example.com" },
    });
    const res = await GET(new Request("http://localhost/account/review-photo/clxxxxxxxx"), {
      params: Promise.resolve({ photoId: "clxxxxxxxx" }),
    });
    expect(res.status).toBe(404);
    expect(mocks.s3Send).not.toHaveBeenCalled();
  });

  it("returns 200 for the author when PENDING", async () => {
    mocks.getSession.mockResolvedValue({ id: "s1" });
    mocks.getProfile.mockResolvedValue({
      emailAddress: { emailAddress: "Ana@Example.com" },
    });
    const res = await GET(new Request("http://localhost/account/review-photo/clxxxxxxxx"), {
      params: Promise.resolve({ photoId: "clxxxxxxxx" }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/webp");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("Content-Security-Policy")).toContain("sandbox");
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("returns 404 for HIDDEN even for the author", async () => {
    mocks.getSession.mockResolvedValue({ id: "s1" });
    mocks.getProfile.mockResolvedValue({
      emailAddress: { emailAddress: "ana@example.com" },
    });
    mocks.findUnique.mockResolvedValue({
      storageKey: "reviews/rev1/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.webp",
      review: { status: "HIDDEN", authorEmail: "ana@example.com" },
    });
    const res = await GET(new Request("http://localhost/account/review-photo/clxxxxxxxx"), {
      params: Promise.resolve({ photoId: "clxxxxxxxx" }),
    });
    expect(res.status).toBe(404);
    expect(mocks.s3Send).not.toHaveBeenCalled();
  });
});
