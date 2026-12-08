-- Synarava-only: suppress product-page Symbolism section (no Shopify sync).
ALTER TABLE "Product" ADD COLUMN "hideSymbolism" BOOLEAN NOT NULL DEFAULT false;
