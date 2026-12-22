-- Add fulfillment type to Food so products can be PREPARED (kitchen) or
-- READY_TO_SERVE (waiter, bypasses kitchen). Independent of product category.
-- Existing products default to PREPARED for backward compatibility.

-- CreateEnum
CREATE TYPE "FulfillmentType" AS ENUM ('PREPARED', 'READY_TO_SERVE');

-- AlterTable
ALTER TABLE "Food" ADD COLUMN "fulfillmentType" "FulfillmentType" NOT NULL DEFAULT 'PREPARED';

-- CreateIndex
CREATE INDEX "Food_fulfillmentType_idx" ON "Food"("fulfillmentType");
