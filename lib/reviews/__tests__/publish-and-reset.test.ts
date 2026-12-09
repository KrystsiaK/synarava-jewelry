import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  updateMany: vi.fn(),
  update: vi.fn(),
  deleteMany: vi.fn(),
  upsert: vi.fn(),
  findUnique: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    productReview: {
      findMany: mocks.findMany,
      updateMany: mocks.updateMany,
      update: mocks.update,
      findUnique: mocks.findUnique,
    },
    productReviewTranslation: {
      deleteMany: mocks.deleteMany,
      upsert: mocks.upsert,
    },
  },
}));

import {
  setProductReviewStatus,
  updateProductReviewOriginal,
} from "@/lib/reviews/mutations";

describe("setProductReviewStatus publish gate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects PUBLISHED when a required translation is missing", async () => {
    mocks.findMany.mockResolvedValue([
      {
        id: "r1",
        locale: "en",
        title: "Nice",
        body: "Really nice.",
        translations: [{ locale: "pt", title: "Bom", body: "Muito bom." }],
      },
    ]);

    await expect(
      setProductReviewStatus({
        ids: ["r1"],
        status: "PUBLISHED",
        moderatedBy: "admin",
      }),
    ).rejects.toThrow(/Fill translations: RU/i);

    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("publishes when every non-original locale is filled", async () => {
    mocks.findMany.mockResolvedValue([
      {
        id: "r1",
        locale: "en",
        title: "Nice",
        body: "Really nice.",
        translations: [
          { locale: "pt", title: "Bom", body: "Muito bom." },
          { locale: "ru", title: "Отлично", body: "Очень хорошо." },
        ],
      },
    ]);
    mocks.updateMany.mockResolvedValue({ count: 1 });

    await expect(
      setProductReviewStatus({
        ids: ["r1"],
        status: "PUBLISHED",
        moderatedBy: "admin",
      }),
    ).resolves.toBe(1);

    expect(mocks.updateMany).toHaveBeenCalled();
  });

  it("does not require translations when setting HIDDEN or PENDING", async () => {
    mocks.updateMany.mockResolvedValue({ count: 1 });

    await expect(
      setProductReviewStatus({
        ids: ["r1"],
        status: "HIDDEN",
        moderatedBy: "admin",
      }),
    ).resolves.toBe(1);

    expect(mocks.findMany).not.toHaveBeenCalled();
  });
});

describe("updateProductReviewOriginal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.update.mockResolvedValue({ id: "r1" });
    mocks.deleteMany.mockResolvedValue({ count: 2 });
  });

  it("updates original copy and deletes all translations", async () => {
    await updateProductReviewOriginal({
      id: "r1",
      title: "Edited title",
      body: "Edited body that is long enough.",
    });

    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "r1" },
        data: { title: "Edited title", body: "Edited body that is long enough." },
      }),
    );
    expect(mocks.deleteMany).toHaveBeenCalledWith({
      where: { reviewId: "r1" },
    });
  });
});
