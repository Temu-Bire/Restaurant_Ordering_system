-- Allow StockMovement to track both ingredient stock (existing) and ready-to-serve
-- product stock (new). ingredientId becomes nullable; foodId links product stock
-- movements so ready-to-serve deductions/restorations are auditable and idempotent.

ALTER TABLE "StockMovement" ALTER COLUMN "ingredientId" DROP NOT NULL;

ALTER TABLE "StockMovement" ADD COLUMN "foodId" TEXT;

ALTER TABLE "StockMovement"
  ADD CONSTRAINT "StockMovement_foodId_fkey"
  FOREIGN KEY ("foodId") REFERENCES "Food"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "StockMovement_foodId_idx" ON "StockMovement"("foodId");
