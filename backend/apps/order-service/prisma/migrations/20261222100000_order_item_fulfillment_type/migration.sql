-- Track fulfillment type per order item (snapshot) and item-level serving
-- status. Supports PREPARED (kitchen) and READY_TO_SERVE (waiter) products.

-- CreateEnum
CREATE TYPE "FulfillmentType" AS ENUM ('PREPARED', 'READY_TO_SERVE');

-- CreateEnum
CREATE TYPE "OrderItemStatus" AS ENUM ('PENDING', 'PREPARING', 'READY', 'SERVED', 'CANCELLED');

-- AlterTable
ALTER TABLE "Order" ADD COLUMN "stockDeducted" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN "fulfillmentType" "FulfillmentType" NOT NULL DEFAULT 'PREPARED';
ALTER TABLE "OrderItem" ADD COLUMN "status" "OrderItemStatus" NOT NULL DEFAULT 'PENDING';

-- CreateIndex
CREATE INDEX "OrderItem_status_idx" ON "OrderItem"("status");
CREATE INDEX "OrderItem_fulfillmentType_idx" ON "OrderItem"("fulfillmentType");
