# Schema Split for Microservices Architecture

This document maps every model and enum from the monolith schema to its owning service in the microservices architecture, and explains how cross-service relations are handled.

## Service Ownership

### identity-service
**Purpose:** User management, authentication, and customer profiles.

**Models:**
- `User` - User accounts, credentials, and profile data
- `Address` - Customer delivery addresses (owned by User)
- `BranchMembership` - Links users to branches with role at that branch (plain branchId reference to catalog-service)

**Enums:**
- `LegacyRole` - Legacy roles from monolith (CUSTOMER, STAFF, ADMIN) for migration only
- `Role` - New granular roles (SUPER_ADMIN, HQ_MANAGER, BRANCH_MANAGER, CASHIER, WAITER, CHEF, INVENTORY_CLERK)

**Cross-service relations:**
- `User` → `Order` (orders): Plain ID `customerId` in Order service
- `User` → `Order` (handoverStaff): Plain ID `handoverStaffId` in Order service
- `User` → `Payment` (customer): Plain ID `customerId` in Payment service
- `User` → `Payment` (recordedBy): Plain ID `recordedById` in Payment service
- `User` → `Review` (user): Plain ID `userId` in Engagement service
- `User` → `Review` (moderatedBy): Plain ID `moderatedById` in Engagement service
- `User` → `StockMovement` (user): Plain ID `userId` in Inventory service
- `User` → `Notification` (recipient): Plain ID `recipientUserId` in Notification service
- `Address` → `Order`: Plain ID `addressId` in Order service with snapshot data (deliveryAddressText, deliveryDistanceKm)
- `BranchMembership` → `Branch`: Plain ID `branchId` from catalog-service

### catalog-service
**Purpose:** Menu management, restaurant configuration, branch management, and delivery settings.

**Models:**
- `Category` - Food categories
- `Food` - Menu items with pricing and availability
- `Branch` - Restaurant branches (address, phone, location, etc.)
- `BranchFoodOverride` - Branch-specific price or availability overrides for food items
- `BranchSettings` - Branch-specific settings (tax rates, delivery fees, etc.)
- `DeliveryTier` - Delivery fee tiers based on distance
- `Settings` - Global restaurant settings (tax rates, currency, etc.)

**Enums:**
- None (all related enums are in other services)

**Cross-service relations:**
- `Food` → `OrderItem`: Plain ID `foodId` in Order service with snapshot data (name, unitPrice at order time - never rewritten on past orders)
- `Food` → `Review`: Plain ID `foodId` in Engagement service
- `Settings` - Used by all services but owned by catalog. Services subscribe to `settings.changed` events for updates.
- `Branch` - Referenced by BranchMembership in identity-service (plain branchId)

**Branch overrides:** Food and Settings have branch-specific overrides using separate tables (BranchFoodOverride, BranchSettings). Query time merges base table with override table where override exists.

### order-service
**Purpose:** Order lifecycle, table management, reservations, and delivery configuration.

**Models:**
- `Order` - Orders with items, totals, and status (includes branchId)
- `OrderItem` - Individual items in an order
- `RestaurantTable` - Dining tables for dine-in orders (includes branchId)
- `Reservation` - Table reservations for dine-in (includes branchId)
- `DeliveryTier` - Delivery fee tiers based on distance (includes branchId)
- `DeliveryConfig` - Branch-specific delivery configuration (includes branchId)

**Enums:**
- `OrderStatus` - PENDING, CONFIRMED, PREPARING, READY, COMPLETED, CANCELLED, SERVED, PICKED_UP, OUT_FOR_DELIVERY, DELIVERED
- `OrderType` - DINE_IN, TAKEAWAY, DELIVERY
- `TableStatus` - FREE, OCCUPIED, RESERVED, AVAILABLE, CLEANING

**Cross-service relations:**
- `Order` → `User` (customer): Plain ID `customerId` with snapshot (customerName, customerPhone from user profile at order time)
- `Order` → `User` (handoverStaff): Plain ID `handoverStaffId` with snapshot (staffName)
- `Order` → `Address`: Plain ID `addressId` with snapshot (deliveryAddressText, deliveryDistanceKm, full address details)
- `Order` → `RestaurantTable`: Local relation (same service)
- `Order` → `Payment`: Plain ID `paymentId` in Order service (1:1 relation, retries allowed as new transaction references)
- `OrderItem` → `Food`: Plain ID `foodId` with snapshot (name, unitPrice at order time - never rewritten on past orders)
- `OrderItem` → `Review`: Plain ID `reviewId` in Engagement service

**Stock reservation:** Order service owns the 15-minute soft reserve timeout on order placement. Inventory service handles the actual stock deduction on order confirmation and release on cancellation.

### kitchen-service
**Purpose:** Kitchen operations, preparation tickets, and cooking status.

**Models:**
- None in current schema - needs new models for:
  - `KitchenTicket` - Represents an order in the kitchen
  - `TicketItem` - Individual items being prepared
  - `PreparationStatus` - IN_QUEUE, PREPARING, READY, SERVED

**Enums:**
- New enum needed for preparation status

**Cross-service relations:**
- `KitchenTicket` → `Order`: Plain ID `orderId` with snapshot (orderNumber, tableLabel, type, specialInstructions)
- `KitchenTicket` → `Food`: Plain ID `foodId` with snapshot (name)

### payment-service
**Purpose:** Payment processing, refunds, and payment methods.

**Models:**
- `Payment` - Payment records with provider and status (includes branchId)

**Enums:**
- `PaymentStatus` - UNPAID, PENDING, PAID, FAILED, EXPIRED, REFUNDED
- `PaymentMethod` - CASH, CARD, MOBILE

**Cross-service relations:**
- `Payment` → `Order`: Plain ID `orderId` with snapshot (orderNumber, total amount)
- `Payment` → `User` (customer): Plain ID `customerId` with snapshot (customerName, email)
- `Payment` → `User` (recordedBy): Plain ID `recordedById` with snapshot (staffName)

### inventory-service
**Purpose:** Stock management, recipes, suppliers, purchasing, and transfers.

**Models:**
- `Ingredient` - Inventory items with stock levels (includes branchId)
- `StockMovement` - Stock change records (receive, waste, count, adjustment, consumption) (includes branchId)
- `RecipeLine` - Recipe definitions linking food to ingredients (includes foodId as plain ID from catalog-service)

**Enums:**
- `InventoryCategory` - INGREDIENTS, BEVERAGES, DRY_GOODS, PACKAGING, SUPPLIES
- `InventoryStatus` - ACTIVE, INACTIVE
- `MovementType` - RECEIVE, WASTE, COUNT, ADJUSTMENT, ORDER_CONSUMPTION

**Missing models** (mentioned in requirements but not in current schema):
- `Supplier` - Ingredient suppliers
- `PurchaseOrder` - Purchase orders from suppliers
- `Transfer` - Stock transfers between branches

**Cross-service relations:**
- `Ingredient` → `RecipeLine`: Local relation (same service)
- `RecipeLine` → `Food`: Plain ID `foodId` from catalog-service
- `Ingredient` → `StockMovement`: Local relation (same service)
- `StockMovement` → `User`: Plain ID `userId` with snapshot (userName)

### workforce-service
**Purpose:** Employee management, shifts, and time tracking.

**Models:**
- None in current schema - needs new models for:
  - `Employee` - Extended user data for staff (employeeId, hireDate, etc.) - no salary data in MVP
  - `Shift` - Work shifts (includes branchId)
  - `ShiftAssignment` - Employee assigned to shifts (includes branchId)
  - `TimeClockEntry` - Clock in/out records (includes branchId)

**Enums:**
- New enum needed for shift status

**Cross-service relations:**
- `Employee` → `User`: Plain ID `userId` from Identity service
- `ShiftAssignment` → `Employee`: Local relation
- `TimeClockEntry` → `Employee`: Local relation with snapshot (employeeName)

### engagement-service
**Purpose:** Loyalty programs, promotions, reviews, and customer engagement.

**Models:**
- `Review` - Customer reviews for food items (includes branchId)

**Missing models** (MVP only - simplified for now):
- `LoyaltyAccount` - Customer loyalty account (points balance) (includes branchId)
- `LoyaltyTransaction` - Points earned/redeemed (includes branchId)

**Models deferred (not in MVP):**
- `LoyaltyProgram` - Loyalty program rules
- `Promotion` - Promotional campaigns
- `PromotionApplication` - Applied promotions to orders

**Enums:**
- None currently (Review has moderation status but not an enum)

**Cross-service relations:**
- `Review` → `User` (user): Plain ID `userId` with snapshot (userName)
- `Review` → `User` (moderatedBy): Plain ID `moderatedById` with snapshot (moderatorName)
- `Review` → `Food`: Plain ID `foodId` with snapshot (foodName)
- `Review` → `Order`: Plain ID `orderId` with snapshot (orderNumber)
- `Review` → `OrderItem`: Plain ID `orderItemId` with snapshot (itemName)

**Moderation:** Branch managers moderate their branch's reviews. SUPER_ADMIN and HQ_MANAGER moderate all reviews.

### notification-service
**Purpose:** Sending notifications to users (email, SMS, push, in-app).

**Models:**
- `Notification` - Notification records for users

**Enums:**
- `NotificationType` - ORDER_CONFIRMATION, ORDER_STATUS_UPDATE, PAYMENT_SUCCESS, PAYMENT_FAILURE, PAYMENT_ISSUE, NEW_ORDER, ORDER_CANCELLED, USER_REGISTRATION, SYSTEM_EVENT

**Cross-service relations:**
- `Notification` → `User`: Plain ID `recipientUserId` with snapshot (userName, email, phone for delivery)

**Delivery:** Notification service doesn't own the delivery channels (email, SMS, push). It may call external providers or integrate with a messaging service.

### reporting-service
**Purpose:** Analytics, dashboards, and business intelligence.

**Models:**
- May have aggregation tables for performance (built from events)

**Cross-service relations:**
- None - reporting service subscribes to events and builds its own tables. No direct HTTP calls to other services. The API gateway does not authorize or aggregate dashboards.

## Cross-Service Relation Patterns

### 1. Plain ID with Snapshot
Most cross-service relations use a plain ID field. The service that owns the data publishes events when the data changes, and consumers update their local snapshots.

**Example:** Order service stores `customerId` and also stores `customerName`, `customerPhone` in the Order record as a snapshot. When a user updates their profile, identity-service publishes `user.updated` event, and order-service updates relevant recent orders or keeps a separate customer snapshot table.

### 2. Event-Driven Snapshots
For frequently accessed data, services maintain local snapshot tables that are updated via events.

**Example:** Catalog service maintains a snapshot of ingredients (ID, name, unit) from inventory-service to validate recipes without calling inventory-service on every request.

### 3. HTTP Call with Timeout
When data is needed immediately and an event-driven approach is too slow, services make direct HTTP calls with a timeout.

**Example:** When placing an order, order-service may call catalog-service to get current food prices, or call inventory-service to check stock availability (with a 2-second timeout, falling back to cached data if it fails).

### 4. No Network in Transactions
Database transactions never include network calls. Stock reservation is done by:
1. Starting transaction in inventory-service
2. Reserving stock locally
3. Publishing `stock.reserved` event (outbox pattern)
4. Committing transaction
5. Order-service consumes the event and updates the order

## Branch-Based Isolation

Every record that belongs to a branch must have a `branchId` field. The branch is determined from the `x-branch-id` header in the request.

**Models needing branchId:**
- All models in catalog-service (Food, Category may have branch-specific overrides)
- All models in order-service (Order, RestaurantTable)
- All models in inventory-service (Ingredient, StockMovement - may differ per branch)
- All models in kitchen-service (KitchenTicket)
- All models in workforce-service (Shift, ShiftAssignment, TimeClockEntry)
- Engagement service models (Promotion may be branch-specific)

**Models without branchId (global):**
- Identity service models (User, Address) - users can access multiple branches
- Payment service models (Payment) - can be processed centrally or per branch
- Notification service models (Notification) - sent to users regardless of branch
- Reporting service - aggregates across branches

## Missing Models to Add

Based on the requirements, the following models need to be added:

### identity-service
- `BranchMembership` - Links users to branches with role at that branch (plain branchId)

### catalog-service
- `Branch` - Branch details (address, phone, location, etc.)
- `BranchFoodOverride` - Branch-specific price or availability overrides for food items
- `BranchSettings` - Branch-specific settings (tax rates, delivery fees, etc.)

### order-service
- `Reservation` - Table reservations for dine-in (includes branchId)
- `DeliveryConfig` - Branch-specific delivery configuration (includes branchId)

### kitchen-service
- `KitchenTicket` - Kitchen preparation tickets (includes branchId)
- `TicketItem` - Items within a ticket
- `PreparationStatus` enum

### inventory-service
- `Supplier` - Ingredient suppliers
- `PurchaseOrder` - Purchase orders from suppliers
- `PurchaseOrderItem` - Items in a purchase order
- `Transfer` - Stock transfers between branches
- `TransferItem` - Items in a transfer

### workforce-service
- `Employee` - Extended staff profile (no salary data in MVP)
- `Shift` - Work shift definitions (includes branchId)
- `ShiftAssignment` - Employee assigned to shifts (includes branchId)
- `TimeClockEntry` - Clock in/out records (includes branchId)
- `ShiftStatus` enum

### engagement-service (MVP only)
- `LoyaltyAccount` - Customer loyalty account (points balance) (includes branchId)
- `LoyaltyTransaction` - Points earned/redeemed (includes branchId)

### engagement-service (deferred - not in MVP)
- `LoyaltyProgram` - Loyalty program configuration
- `Promotion` - Promotional campaigns
- `PromotionApplication` - Applied promotions

## Database Architecture

All services share one PostgreSQL database (`restaurant_ordering`). Each service owns a dedicated PostgreSQL schema inside it, selected through the `schema` parameter of its `DATABASE_URL` (e.g. `postgresql://.../restaurant_ordering?schema=orders`). Each service's tables and its `_prisma_migrations` bookkeeping live in its own schema, so schemas evolve independently.

| Service | PostgreSQL schema |
|---------|-------------------|
| identity-service | `identity` |
| catalog-service | `catalog` |
| order-service | `orders` |
| inventory-service | `inventory` |
| kitchen-service | `kitchen` |
| payment-service | `payment` |
| workforce-service | `workforce` |
| engagement-service | `engagement` |
| notification-service | `notification` |
| reporting-service | `reporting` |

Keeping each service in a separate schema avoids collisions between same-named models (`Outbox`, `Inbox`) and enums (`PaymentStatus`, `OrderType`, `PaymentMethod`) while still running everything on a single database instance.

## File Storage

Keep the monolith's current storage provider if it is a cloud one. Otherwise use a volume owned by the service behind a storage interface. S3 can come later. Each service manages its own file storage (food images in catalog-service, avatars in identity-service).

## Real-time Communication

notification-service and kitchen-service own their Socket.IO gateways with the Redis adapter for scaling. The API gateway only proxies WebSocket connections to these services.
