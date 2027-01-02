import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireAdminSession: vi.fn(),
  findMany: vi.fn(),
  update: vi.fn(),
  transaction: vi.fn(),
  productFindMany: vi.fn(),
  listPairingsForProduct: vi.fn(),
  revalidatePath: vi.fn(),
  revalidateStorefront: vi.fn(),
  revalidateStorefrontPath: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/auth/admin-session", () => ({ requireAdminSession: mocks.requireAdminSession }));
vi.mock("@/lib/content/revalidate-storefront", () => ({
  revalidateStorefront: mocks.revalidateStorefront,
  revalidateStorefrontPath: mocks.revalidateStorefrontPath,
}));
vi.mock("@/lib/commerce/product-pairings", () => ({
  addProductPairingImage: vi.fn(),
  createProductPairing: vi.fn(),
  deleteProductPairing: vi.fn(),
  deleteProductPairingImage: vi.fn(),
  listPairingsForProduct: mocks.listPairingsForProduct,
  ProductPairingError: class ProductPairingError extends Error {},
  reorderProductPairingImage: vi.fn(),
}));
vi.mock("@/lib/media/local-upload", () => ({ savePairingImageUpload: vi.fn() }));
vi.mock("@/lib/products/gallery", () => ({ deleteStoredGalleryObject: vi.fn() }));
vi.mock("@/lib/s3", () => ({ getS3Bucket: vi.fn(), getS3PublicUrl: vi.fn(() => "") }));
vi.mock("@/lib/db", () => ({
  db: {
    productPairing: {
      findMany: mocks.findMany,
      update: mocks.update,
    },
    product: { findMany: mocks.productFindMany },
    $transaction: mocks.transaction,
  },
}));

import { reorderProductPairingsAction } from "../product-pairings";

const rows = [
  { id: "pair-a", sortOrder: 0, addonProductId: "addon-a" },
  { id: "pair-b", sortOrder: 1, addonProductId: "addon-b" },
  { id: "pair-c", sortOrder: 2, addonProductId: "addon-c" },
];

describe("reorderProductPairingsAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireAdminSession.mockResolvedValue({ username: "admin" });
    mocks.findMany.mockResolvedValue(rows);
    mocks.update.mockResolvedValue({});
    mocks.transaction.mockImplementation(async (ops: unknown) => ops);
    mocks.productFindMany.mockResolvedValue([]);
    mocks.listPairingsForProduct.mockResolvedValue([]);
  });

  it("saves a jump of several places in one transaction", async () => {
    const result = await reorderProductPairingsAction("prod-1", ["pair-c", "pair-a", "pair-b"]);
    expect(result.error).toBeUndefined();
    expect(mocks.transaction).toHaveBeenCalledTimes(1);
    expect(mocks.update).toHaveBeenCalledWith({ where: { id: "pair-c" }, data: { sortOrder: 0 } });
    expect(mocks.update).toHaveBeenCalledWith({ where: { id: "pair-a" }, data: { sortOrder: 1 } });
    expect(mocks.update).toHaveBeenCalledWith({ where: { id: "pair-b" }, data: { sortOrder: 2 } });
  });

  it("rejects a foreign id and changes nothing", async () => {
    const result = await reorderProductPairingsAction("prod-1", ["pair-a", "pair-b", "other"]);
    expect(result.error).toMatch(/exactly this product/i);
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("rejects a missing id and changes nothing", async () => {
    const result = await reorderProductPairingsAction("prod-1", ["pair-a", "pair-b"]);
    expect(result.error).toMatch(/exactly this product/i);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("rejects a duplicate id and changes nothing", async () => {
    const result = await reorderProductPairingsAction("prod-1", ["pair-a", "pair-a", "pair-c"]);
    expect(result.error).toMatch(/duplicate/i);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("rejects when there is no admin session", async () => {
    mocks.requireAdminSession.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(reorderProductPairingsAction("prod-1", ["pair-c", "pair-a", "pair-b"])).rejects.toThrow(
      /NEXT_REDIRECT/,
    );
    expect(mocks.findMany).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
});
