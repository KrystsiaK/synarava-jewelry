-- Product symbolism removed from PDP / admin; collection symbolism unchanged.
ALTER TABLE "Product" DROP COLUMN IF EXISTS "hideSymbolism";
ALTER TABLE "Product" DROP COLUMN IF EXISTS "symbolismLabel";
ALTER TABLE "Product" DROP COLUMN IF EXISTS "symbolismTitle";
ALTER TABLE "Product" DROP COLUMN IF EXISTS "symbolismBody";
ALTER TABLE "Product" DROP COLUMN IF EXISTS "symbolismBody2";

ALTER TABLE "ProductTranslation" DROP COLUMN IF EXISTS "symbolismLabel";
ALTER TABLE "ProductTranslation" DROP COLUMN IF EXISTS "symbolismTitle";
ALTER TABLE "ProductTranslation" DROP COLUMN IF EXISTS "symbolismBody";
ALTER TABLE "ProductTranslation" DROP COLUMN IF EXISTS "symbolismBody2";
