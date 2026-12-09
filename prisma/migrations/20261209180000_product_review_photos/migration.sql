-- Additive: review photos + upload signal events.
CREATE TABLE "ProductReviewPhoto" (
    "id" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "bytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductReviewPhoto_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ReviewUploadEvent" (
    "id" TEXT NOT NULL,
    "ipHash" TEXT NOT NULL,
    "signal" TEXT NOT NULL,
    "reviewId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReviewUploadEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ProductReviewPhoto_storageKey_key" ON "ProductReviewPhoto"("storageKey");
CREATE UNIQUE INDEX "ProductReviewPhoto_reviewId_position_key" ON "ProductReviewPhoto"("reviewId", "position");
CREATE INDEX "ProductReviewPhoto_sha256_idx" ON "ProductReviewPhoto"("sha256");
CREATE INDEX "ProductReviewPhoto_reviewId_idx" ON "ProductReviewPhoto"("reviewId");

CREATE INDEX "ReviewUploadEvent_ipHash_createdAt_idx" ON "ReviewUploadEvent"("ipHash", "createdAt");
CREATE INDEX "ReviewUploadEvent_reviewId_idx" ON "ReviewUploadEvent"("reviewId");
CREATE INDEX "ReviewUploadEvent_signal_createdAt_idx" ON "ReviewUploadEvent"("signal", "createdAt");

ALTER TABLE "ProductReviewPhoto" ADD CONSTRAINT "ProductReviewPhoto_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "ProductReview"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ReviewUploadEvent" ADD CONSTRAINT "ReviewUploadEvent_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "ProductReview"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- DB-enforced max 3 photos (positions 0..2) even under concurrent inserts.
ALTER TABLE "ProductReviewPhoto" ADD CONSTRAINT "ProductReviewPhoto_position_range_check" CHECK ("position" BETWEEN 0 AND 2);
