-- CreateTable
CREATE TABLE "ProductReviewTranslation" (
    "id" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "body" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductReviewTranslation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProductReviewTranslation_locale_idx" ON "ProductReviewTranslation"("locale");

-- CreateIndex
CREATE UNIQUE INDEX "ProductReviewTranslation_reviewId_locale_key" ON "ProductReviewTranslation"("reviewId", "locale");

-- AddForeignKey
ALTER TABLE "ProductReviewTranslation" ADD CONSTRAINT "ProductReviewTranslation_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "ProductReview"("id") ON DELETE CASCADE ON UPDATE CASCADE;
