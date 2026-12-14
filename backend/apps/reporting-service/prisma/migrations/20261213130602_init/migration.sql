-- CreateEnum
CREATE TYPE "OrderType" AS ENUM ('DINE_IN', 'TAKEAWAY', 'DELIVERY');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'CARD', 'MOBILE');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('UNPAID', 'PENDING', 'PAID', 'FAILED', 'EXPIRED', 'REFUNDED');

-- CreateTable
CREATE TABLE "DailySales" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "totalSales" DECIMAL(18,2) NOT NULL,
    "totalOrders" INTEGER NOT NULL,
    "completedOrders" INTEGER NOT NULL,
    "cancelledOrders" INTEGER NOT NULL,
    "avgOrderValue" DECIMAL(18,2) NOT NULL,
    "cashSales" DECIMAL(18,2) NOT NULL,
    "cardSales" DECIMAL(18,2) NOT NULL,
    "mobileSales" DECIMAL(18,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DailySales_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BranchSales" (
    "id" TEXT NOT NULL DEFAULT 'global',
    "totalSales" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "totalOrders" INTEGER NOT NULL DEFAULT 0,
    "completedOrders" INTEGER NOT NULL DEFAULT 0,
    "cancelledOrders" INTEGER NOT NULL DEFAULT 0,
    "avgOrderValue" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "cashSales" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "cardSales" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "mobileSales" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "lastOrderAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BranchSales_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderStatistics" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "totalOrders" INTEGER NOT NULL DEFAULT 0,
    "pendingOrders" INTEGER NOT NULL DEFAULT 0,
    "confirmedOrders" INTEGER NOT NULL DEFAULT 0,
    "preparingOrders" INTEGER NOT NULL DEFAULT 0,
    "readyOrders" INTEGER NOT NULL DEFAULT 0,
    "completedOrders" INTEGER NOT NULL DEFAULT 0,
    "cancelledOrders" INTEGER NOT NULL DEFAULT 0,
    "servedOrders" INTEGER NOT NULL DEFAULT 0,
    "pickedUpOrders" INTEGER NOT NULL DEFAULT 0,
    "outForDeliveryOrders" INTEGER NOT NULL DEFAULT 0,
    "deliveredOrders" INTEGER NOT NULL DEFAULT 0,
    "dineInOrders" INTEGER NOT NULL DEFAULT 0,
    "takeawayOrders" INTEGER NOT NULL DEFAULT 0,
    "deliveryOrders" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrderStatistics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MenuItemSales" (
    "id" TEXT NOT NULL,
    "foodId" TEXT NOT NULL,
    "foodName" TEXT NOT NULL,
    "categoryId" TEXT,
    "categoryName" TEXT,
    "date" DATE NOT NULL,
    "quantitySold" INTEGER NOT NULL DEFAULT 0,
    "revenue" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "orderCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MenuItemSales_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentStatistics" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "totalPayments" INTEGER NOT NULL DEFAULT 0,
    "successfulPayments" INTEGER NOT NULL DEFAULT 0,
    "failedPayments" INTEGER NOT NULL DEFAULT 0,
    "refundedPayments" INTEGER NOT NULL DEFAULT 0,
    "cashAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "cardAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "mobileAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "refundAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentStatistics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryAlerts" (
    "id" TEXT NOT NULL,
    "ingredientId" TEXT NOT NULL,
    "ingredientName" TEXT NOT NULL,
    "alertType" TEXT NOT NULL,
    "currentStock" DECIMAL(18,4) NOT NULL,
    "minimumStock" DECIMAL(18,4) NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "resolvedAt" TIMESTAMP(3),
    "isResolved" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InventoryAlerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProcessedEvent" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "consumerService" TEXT NOT NULL DEFAULT 'reporting-service',

    CONSTRAINT "ProcessedEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Outbox" (
    "id" TEXT NOT NULL,
    "aggregateId" TEXT NOT NULL,
    "aggregateType" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "eventVersion" INTEGER NOT NULL DEFAULT 1,
    "payload" JSONB NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "correlationId" TEXT NOT NULL,
    "branchId" TEXT,
    "processed" BOOLEAN NOT NULL DEFAULT false,
    "processedAt" TIMESTAMP(3),
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Outbox_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Inbox" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "consumerService" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Inbox_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DailySales_date_idx" ON "DailySales"("date");

-- CreateIndex
CREATE UNIQUE INDEX "DailySales_date_key" ON "DailySales"("date");

-- CreateIndex
CREATE INDEX "OrderStatistics_date_idx" ON "OrderStatistics"("date");

-- CreateIndex
CREATE UNIQUE INDEX "OrderStatistics_date_key" ON "OrderStatistics"("date");

-- CreateIndex
CREATE INDEX "MenuItemSales_foodId_idx" ON "MenuItemSales"("foodId");

-- CreateIndex
CREATE INDEX "MenuItemSales_date_idx" ON "MenuItemSales"("date");

-- CreateIndex
CREATE INDEX "MenuItemSales_categoryId_idx" ON "MenuItemSales"("categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "MenuItemSales_foodId_date_key" ON "MenuItemSales"("foodId", "date");

-- CreateIndex
CREATE INDEX "PaymentStatistics_date_idx" ON "PaymentStatistics"("date");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentStatistics_date_key" ON "PaymentStatistics"("date");

-- CreateIndex
CREATE INDEX "InventoryAlerts_ingredientId_idx" ON "InventoryAlerts"("ingredientId");

-- CreateIndex
CREATE INDEX "InventoryAlerts_alertType_idx" ON "InventoryAlerts"("alertType");

-- CreateIndex
CREATE INDEX "InventoryAlerts_occurredAt_idx" ON "InventoryAlerts"("occurredAt");

-- CreateIndex
CREATE INDEX "InventoryAlerts_isResolved_idx" ON "InventoryAlerts"("isResolved");

-- CreateIndex
CREATE UNIQUE INDEX "ProcessedEvent_eventId_key" ON "ProcessedEvent"("eventId");

-- CreateIndex
CREATE INDEX "ProcessedEvent_eventId_idx" ON "ProcessedEvent"("eventId");

-- CreateIndex
CREATE INDEX "ProcessedEvent_eventType_idx" ON "ProcessedEvent"("eventType");

-- CreateIndex
CREATE INDEX "ProcessedEvent_processedAt_idx" ON "ProcessedEvent"("processedAt");

-- CreateIndex
CREATE INDEX "Outbox_processed_createdAt_idx" ON "Outbox"("processed", "createdAt");

-- CreateIndex
CREATE INDEX "Outbox_eventType_idx" ON "Outbox"("eventType");

-- CreateIndex
CREATE INDEX "Outbox_correlationId_idx" ON "Outbox"("correlationId");

-- CreateIndex
CREATE UNIQUE INDEX "Inbox_eventId_key" ON "Inbox"("eventId");

-- CreateIndex
CREATE INDEX "Inbox_eventId_idx" ON "Inbox"("eventId");

-- CreateIndex
CREATE INDEX "Inbox_eventType_idx" ON "Inbox"("eventType");

-- CreateIndex
CREATE INDEX "Inbox_consumerService_idx" ON "Inbox"("consumerService");
