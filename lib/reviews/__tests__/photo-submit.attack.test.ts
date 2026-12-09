import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findUniqueReview: vi.fn(),
  findUniqueProduct: vi.fn(),
  createReview: vi.fn(),
  createPhotos: vi.fn(),
  findDuplicateSha: vi.fn(),
  createEvent: vi.fn(),
  transaction: vi.fn(),
  putObject: vi.fn(),
  deleteObject: vi.fn(),
  checkRateLimit: vi.fn(),
  getSettings: vi.fn(),
  isAccessible: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    product: { findUnique: mocks.findUniqueProduct },
    productReview: {
      findUnique: mocks.findUniqueReview,
      create: mocks.createReview,
      findMany: vi.fn().mockResolvedValue([]),
    },
    productReviewPhoto: {
      findFirst: mocks.findDuplicateSha,
      createMany: mocks.createPhotos,
      count: vi.fn().mockResolvedValue(0),
    },
    reviewUploadEvent: { create: mocks.createEvent, count: vi.fn().mockResolvedValue(0) },
    $transaction: mocks.transaction,
  },
}));

vi.mock("@/lib/auth/rate-limit", () => ({
  checkRateLimit: mocks.checkRateLimit,
}));

vi.mock("@/lib/reviews/settings", () => ({
  getProductReviewsSettings: mocks.getSettings,
}));

vi.mock("@/lib/shopify/reconciliation", () => ({
  isSynaravaProductAccessible: mocks.isAccessible,
}));

vi.mock("@/lib/reviews/photo-storage", () => ({
  buildReviewPhotoStorageKey: (reviewId: string) => `reviews/${reviewId}/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.webp`,
  isSafeReviewPhotoKey: (key: string) => key.startsWith("reviews/"),
  putReviewPhotoObject: mocks.putObject,
  deleteReviewPhotoObject: mocks.deleteObject,
  deleteReviewPhotoObjects: async (keys: string[]) => {
    for (const key of keys) await mocks.deleteObject(key);
  },
}));

vi.mock("@/lib/content/revalidate-storefront", () => ({
  revalidateStorefrontPath: vi.fn(),
}));

import sharp from "sharp";

import { createReviewFormTimingToken } from "@/lib/reviews/photo-security";
import { collectReviewPhotoParts, submitProductReviewWithPhotos } from "@/lib/reviews/submit-with-photos";

async function jpegFile(name: string, size = 128): Promise<File> {
  const buf = await sharp({
    create: {
      width: size,
      height: size,
      channels: 3,
      background: { r: 200, g: 20, b: 20 },
    },
  })
    .jpeg()
    .toBuffer();
  const bytes = Uint8Array.from(buf);
  const file = new File([bytes], name, { type: "image/jpeg" });
  if (typeof file.arrayBuffer !== "function") {
    Object.defineProperty(file, "arrayBuffer", {
      value: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    });
    Object.defineProperty(file, "_bytes", { value: bytes });
  }
  return file;
}

function baseFields(extra: Record<string, string> = {}) {
  return {
    productSlug: "ring",
    locale: "en",
    rating: "5",
    title: "Great",
    body: "Really lovely piece.",
    authorName: "Ada Lovelace",
    authorEmail: "ada@example.com",
    company: "",
    photosConsent: "on",
    formTiming: createReviewFormTimingToken(Date.now() - 5_000),
    ...extra,
  };
}

describe("collectReviewPhotoParts", () => {
  it("counts empty parts toward the limit (3 files + 1 empty = 4)", () => {
    const fd = new FormData();
    fd.append("photos", new File([new Uint8Array([1])], "a.jpg", { type: "image/jpeg" }));
    fd.append("photos", new File([new Uint8Array([1])], "b.jpg", { type: "image/jpeg" }));
    fd.append("photos", new File([new Uint8Array([1])], "c.jpg", { type: "image/jpeg" }));
    fd.append("photos", new File([], "empty.jpg", { type: "image/jpeg" }));
    const parts = collectReviewPhotoParts(fd);
    expect(parts.length).toBe(4);
  });
});

describe("submitProductReviewWithPhotos — attack cases", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.checkRateLimit.mockResolvedValue({ ok: true });
    mocks.getSettings.mockResolvedValue({ moderationBeforePublish: false });
    mocks.isAccessible.mockReturnValue(true);
    mocks.findUniqueProduct.mockResolvedValue({
      id: "prod_1",
      status: "ACTIVE",
      visibility: "PUBLIC",
      slug: "ring",
    });
    mocks.findUniqueReview.mockResolvedValue(null);
    mocks.findDuplicateSha.mockResolvedValue(null);
    mocks.putObject.mockResolvedValue(undefined);
    mocks.deleteObject.mockResolvedValue(undefined);
    mocks.createEvent.mockResolvedValue({});
    mocks.transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => {
      const tx = {
        productReview: {
          create: mocks.createReview.mockResolvedValue({
            id: "rev_1",
            status: "PENDING",
          }),
        },
        productReviewPhoto: {
          createMany: mocks.createPhotos.mockResolvedValue({ count: 1 }),
          findFirst: mocks.findDuplicateSha,
        },
        reviewUploadEvent: { create: mocks.createEvent },
      };
      return fn(tx);
    });
  });

  it("rejects Content-Length above budget before any DB/S3 work", async () => {
    const result = await submitProductReviewWithPhotos({
      fields: baseFields(),
      photos: [],
      ip: "1.2.3.4",
      contentLength: 20 * 1024 * 1024,
    });
    expect(result.notice).toBe("rateLimited");
    expect(mocks.putObject).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("rejects 4 photo parts without saving anything", async () => {
    const photos = await Promise.all([
      jpegFile("a.jpg"),
      jpegFile("b.jpg"),
      jpegFile("c.jpg"),
      jpegFile("d.jpg"),
    ]);
    const result = await submitProductReviewWithPhotos({
      fields: baseFields(),
      photos,
      ip: "1.2.3.4",
      contentLength: 1000,
    });
    expect(result.notice).toBe("checkFields");
    expect(result.fieldErrors?.photos).toBeTruthy();
    expect(mocks.putObject).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("rejects total photo bytes > 12 MB", async () => {
    // Three ~4.1MB buffers labeled as files (skip sharp by using oversized raw files
    // that fail too_large in pipeline — still must not hit S3).
    const big = new File([Buffer.alloc(4.1 * 1024 * 1024)], "a.jpg", { type: "image/jpeg" });
    const result = await submitProductReviewWithPhotos({
      fields: baseFields(),
      photos: [big, big, big],
      ip: "1.2.3.4",
      contentLength: 13 * 1024 * 1024,
    });
    expect(["checkFields", "rateLimited", "publishFailed"]).toContain(result.notice);
    expect(mocks.putObject).not.toHaveBeenCalled();
  });

  it("existing email+product returns neutral success with zero S3 uploads", async () => {
    mocks.findUniqueReview.mockResolvedValue({ id: "existing", status: "PENDING" });
    const photo = await jpegFile("a.jpg");
    const result = await submitProductReviewWithPhotos({
      fields: baseFields(),
      photos: [photo],
      ip: "1.2.3.4",
      contentLength: 1000,
    });
    expect(result.notice).toBe("success");
    expect(mocks.putObject).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("rejects without photo consent when photos present", async () => {
    const photo = await jpegFile("a.jpg");
    const result = await submitProductReviewWithPhotos({
      fields: baseFields({ photosConsent: "" }),
      photos: [photo],
      ip: "1.2.3.4",
      contentLength: 1000,
    });
    expect(result.notice).toBe("checkFields");
    expect(result.fieldErrors?.photosConsent).toBeTruthy();
    expect(mocks.putObject).not.toHaveBeenCalled();
  });

  it("forces PENDING when photos are attached even if moderation is off", async () => {
    mocks.getSettings.mockResolvedValue({ moderationBeforePublish: false });
    const photo = await jpegFile("a.jpg");
    mocks.createReview.mockResolvedValue({ id: "rev_1", status: "PENDING" });
    const result = await submitProductReviewWithPhotos({
      fields: baseFields(),
      photos: [photo],
      ip: "1.2.3.4",
      contentLength: 1000,
    });
    expect(result.notice).toBe("pendingModeration");
    expect(mocks.createReview).toHaveBeenCalled();
    const createArg = mocks.createReview.mock.calls[0]?.[0];
    expect(createArg?.data?.status ?? createArg?.status).toBe("PENDING");
  });

  it("compensates: deletes S3 objects when DB transaction fails", async () => {
    mocks.transaction.mockRejectedValue(new Error("db down"));
    const photo = await jpegFile("a.jpg");
    const result = await submitProductReviewWithPhotos({
      fields: baseFields(),
      photos: [photo],
      ip: "1.2.3.4",
      contentLength: 1000,
    });
    expect(result.notice).toBe("publishFailed");
    expect(mocks.putObject).toHaveBeenCalled();
    expect(mocks.deleteObject).toHaveBeenCalled();
  });

  it("records duplicate_sha256 signal when hash already exists", async () => {
    mocks.findDuplicateSha.mockResolvedValue({ id: "other_photo", reviewId: "other" });
    const photo = await jpegFile("a.jpg");
    await submitProductReviewWithPhotos({
      fields: baseFields(),
      photos: [photo],
      ip: "1.2.3.4",
      contentLength: 1000,
    });
    expect(mocks.createEvent).toHaveBeenCalled();
    const signals = mocks.createEvent.mock.calls.map(
      (call) => call[0]?.data?.signal ?? call[0]?.signal,
    );
    expect(signals).toContain("duplicate_sha256");
  });

  it("rate limit refusal uploads nothing", async () => {
    mocks.checkRateLimit.mockResolvedValueOnce({ ok: false, retryAfterSeconds: 60 });
    const photo = await jpegFile("a.jpg");
    const result = await submitProductReviewWithPhotos({
      fields: baseFields(),
      photos: [photo],
      ip: "1.2.3.4",
      contentLength: 1000,
    });
    expect(result.notice).toBe("rateLimited");
    expect(mocks.putObject).not.toHaveBeenCalled();
  });
});
