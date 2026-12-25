import { beforeEach, describe, expect, it, vi } from "vitest";

const tx = vi.hoisted(() => ({
  productReview: { findUnique: vi.fn(), update: vi.fn() },
  productReviewTranslation: { delete: vi.fn(), update: vi.fn() },
}));

vi.mock("@/lib/db", () => ({
  db: { $transaction: (run: (client: typeof tx) => unknown) => run(tx) },
}));

import { changeProductReviewLocale } from "@/lib/reviews/mutations";

function stored(translations: Array<{ id: string; body: string }>) {
  tx.productReview.findUnique.mockResolvedValue({ locale: "ru", body: "Muito bom.", translations });
}

describe("changeProductReviewLocale", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tx.productReview.update.mockResolvedValue({ translations: [] });
  });

  it("swaps: the text stored under the new language moves to the old one", async () => {
    stored([{ id: "t-pt", body: "Очень хорошо." }]);
    await changeProductReviewLocale({ id: "r1", locale: "PT" });
    expect(tx.productReviewTranslation.update).toHaveBeenCalledWith({
      where: { id: "t-pt" },
      data: { locale: "ru" },
    });
    expect(tx.productReview.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "r1" }, data: { locale: "pt" } }),
    );
  });

  it("leaves a real translation in place, so a wrong choice can be undone", async () => {
    stored([{ id: "t-pt", body: "Gostei muito da pulseira, uso-a sem tirar há uma semana." }]);
    await changeProductReviewLocale({ id: "r1", locale: "pt" });
    expect(tx.productReviewTranslation.update).not.toHaveBeenCalled();
    expect(tx.productReviewTranslation.delete).not.toHaveBeenCalled();
  });

  it("remembers a language the admin chose by hand", async () => {
    stored([]);
    await changeProductReviewLocale({ id: "r1", locale: "pt", confirmed: true });
    expect(tx.productReview.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { locale: "pt", localeConfirmed: true } }),
    );
  });

  it("drops a copy of the original instead of moving it", async () => {
    stored([{ id: "t-pt", body: " Muito bom. " }]);
    await changeProductReviewLocale({ id: "r1", locale: "pt" });
    expect(tx.productReviewTranslation.delete).toHaveBeenCalledWith({ where: { id: "t-pt" } });
    expect(tx.productReviewTranslation.update).not.toHaveBeenCalled();
  });

  it("touches no translation when the new language has none", async () => {
    stored([]);
    await changeProductReviewLocale({ id: "r1", locale: "pl" });
    expect(tx.productReviewTranslation.delete).not.toHaveBeenCalled();
    expect(tx.productReviewTranslation.update).not.toHaveBeenCalled();
    expect(tx.productReview.update).toHaveBeenCalled();
  });
});
