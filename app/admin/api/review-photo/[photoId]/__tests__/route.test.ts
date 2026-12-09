import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  requireAdmin: vi.fn(),
  s3Send: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: { productReviewPhoto: { findUnique: mocks.findUnique } },
}));
vi.mock("@/lib/auth/admin-session", () => ({
  requireAdminSession: mocks.requireAdmin,
}));
vi.mock("@/lib/s3", () => ({
  getS3: () => ({ send: mocks.s3Send }),
  getS3Bucket: () => "bucket",
}));

import { GET } from "../route";

describe("GET /admin/api/review-photo/[photoId]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireAdmin.mockResolvedValue({ username: "admin" });
    mocks.s3Send.mockResolvedValue({
      Body: { transformToWebStream: () => new ReadableStream() },
      ContentLength: 12,
    });
  });

  it("returns 404 when admin session is missing", async () => {
    mocks.requireAdmin.mockRejectedValue(new Error("NEXT_REDIRECT"));
    mocks.findUnique.mockResolvedValue({
      storageKey: "reviews/rev1/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.webp",
      review: { status: "PENDING" },
    });
    const res = await GET(new Request("http://localhost/admin/api/review-photo/clxxxxxxxx"), {
      params: Promise.resolve({ photoId: "clxxxxxxxx" }),
    });
    expect(res.status).toBe(404);
    expect(mocks.s3Send).not.toHaveBeenCalled();
  });

  it("returns 200 webp for PENDING with private no-store when admin is signed in", async () => {
    mocks.findUnique.mockResolvedValue({
      storageKey: "reviews/rev1/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.webp",
      review: { status: "PENDING" },
    });
    const res = await GET(new Request("http://localhost/admin/api/review-photo/clxxxxxxxx"), {
      params: Promise.resolve({ photoId: "clxxxxxxxx" }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/webp");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("Content-Security-Policy")).toContain("sandbox");
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    expect(mocks.requireAdmin).toHaveBeenCalled();
  });

  it("returns 200 for HIDDEN and PUBLISHED reviews for admin", async () => {
    for (const status of ["HIDDEN", "PUBLISHED"] as const) {
      mocks.findUnique.mockResolvedValue({
        storageKey: "reviews/rev1/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.webp",
        review: { status },
      });
      const res = await GET(new Request("http://localhost/admin/api/review-photo/clxxxxxxxx"), {
        params: Promise.resolve({ photoId: "clxxxxxxxx" }),
      });
      expect(res.status).toBe(200);
      expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    }
  });
});
