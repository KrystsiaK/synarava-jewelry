import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  getAdmin: vi.fn(),
  s3Send: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: { productReviewPhoto: { findUnique: mocks.findUnique } },
}));
vi.mock("@/lib/auth/admin-session", () => ({
  getCurrentAdminSession: mocks.getAdmin,
}));
vi.mock("@/lib/s3", () => ({
  getS3: () => ({ send: mocks.s3Send }),
  getS3Bucket: () => "bucket",
}));

import { GET } from "../route";

describe("GET /media/review-photo/[photoId]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getAdmin.mockResolvedValue(null);
    mocks.s3Send.mockResolvedValue({
      Body: { transformToWebStream: () => new ReadableStream() },
      ContentLength: 12,
    });
  });

  it("returns 404 for PENDING to anonymous visitors", async () => {
    mocks.findUnique.mockResolvedValue({
      storageKey: "reviews/rev1/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.webp",
      review: { status: "PENDING" },
    });
    const res = await GET(new Request("http://localhost/media/review-photo/clxxxxxxxx"), {
      params: Promise.resolve({ photoId: "clxxxxxxxx" }),
    });
    expect(res.status).toBe(404);
    expect(mocks.s3Send).not.toHaveBeenCalled();
  });

  it("returns 404 for HIDDEN to anonymous visitors", async () => {
    mocks.findUnique.mockResolvedValue({
      storageKey: "reviews/rev1/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.webp",
      review: { status: "HIDDEN" },
    });
    const res = await GET(new Request("http://localhost/media/review-photo/clxxxxxxxx"), {
      params: Promise.resolve({ photoId: "clxxxxxxxx" }),
    });
    expect(res.status).toBe(404);
  });

  it("returns 404 for PENDING even when an admin session mock is present (no admin branch)", async () => {
    mocks.getAdmin.mockResolvedValue({ username: "admin" });
    mocks.findUnique.mockResolvedValue({
      storageKey: "reviews/rev1/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.webp",
      review: { status: "PENDING" },
    });
    const res = await GET(new Request("http://localhost/media/review-photo/clxxxxxxxx"), {
      params: Promise.resolve({ photoId: "clxxxxxxxx" }),
    });
    expect(res.status).toBe(404);
    expect(mocks.s3Send).not.toHaveBeenCalled();
    expect(mocks.getAdmin).not.toHaveBeenCalled();
  });

  it("returns 200 image/webp + nosniff for PUBLISHED", async () => {
    mocks.findUnique.mockResolvedValue({
      storageKey: "reviews/rev1/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.webp",
      review: { status: "PUBLISHED" },
    });
    const res = await GET(new Request("http://localhost/media/review-photo/clxxxxxxxx"), {
      params: Promise.resolve({ photoId: "clxxxxxxxx" }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/webp");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("Content-Security-Policy")).toContain("sandbox");
    expect(res.headers.get("Cache-Control")).toMatch(/public/);
  });
});
