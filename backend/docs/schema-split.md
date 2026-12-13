# Schema Split for Microservices Architecture

The system is branchless: one restaurant, one global menu and settings. There are no branches, branch memberships, or per-branch overrides anywhere. All services share one PostgreSQL database (`restaurant_ordering`), each owning its own schema via `?schema=<service>`. Cross-service references are plain IDs with denormalized snapshots — never cross-schema joins or foreign keys.

## Service Ownership

### identity-service (schema: identity, port 3011)

Purpose: user management, authentication, customer profiles.

Models:

- `User` — accounts, credentials (bcrypt hash), profile data, `role` enum, `active`, `avatarPath`
- `Address` — customer delivery addresses (label, recipient, phone, city/area/street, optional lat/lng, delivery instructions, `isDefault`)

Enums:

- `Role` — exactly `ADMIN | WAITER | CHEF | CUSTOMER`

Removed: `BranchMembership` (migration `20261212130000_branchless_roles` maps `SUPER_ADMIN`/`BRANCH_MANAGER` → `ADMIN` and drops the table).

### catalog-service (schema: catalog, port 3012)

Purpose: the single global catalog — menu, settings, ingredient stock, tables, reservations, reviews.

Models:

- `Category` — food categories (`name` unique, `isActive`, `orderIndex`)
- `Food` — menu items: `price`, `imagePath`, `isAvailable`, `availableQuantity` (**null = unlimited**; otherwise atomically reserved/released by Order), `categoryId`
- `Settings` — singleton (`id = "default"`): name/phone/address/currency/taxRate, `dineInEnabled`/`takeawayEnabled`/`deliveryEnabled`, `deliveryFee`, payment-method flags (mobile-only in practice), `lowStockMinimum`, `maxDeliveryDistanceKm`, `minDeliveryOrderAmount`, `restaurantLat`/`restaurantLng`
- `Ingredient` — stock items: `unit`, `description`, `stock`, `minimum`, `unitCost`, `isActive`
- `StockMovement` — ledger rows (`PURCHASE | ADJUSTMENT | COUNT | WASTE`, `quantityChanged`, `previousQuantity`, `newQuantity`, `reason`, `userId`/`userName` snapshots)
- `RestaurantTable` — `name` unique, `seats`, `status` (`FREE | AVAILABLE | OCCUPIED | RESERVED | CLEANING`), `section`, `activeOrderId`, `heldUntil`
- `Reservation` — `tableId`, customer name/phone (+ optional `customerId`), `partySize`, `reservationAt`, `durationMinutes`, `status` (`PENDING | CONFIRMED | CANCELLED | COMPLETED | NO_SHOW`), `orderId`, `notes`
- `Review` — `foodId`, `orderId`, `orderItemId`, `userId`, `userName` snapshot, `rating`, `comment`, moderation fields; unique `[orderItemId, userId]`; statuses `PENDING | APPROVED | REJECTED | HIDDEN` (new reviews default visible `APPROVED`)

Removed from the old catalog schema: `Branch`, `BranchFoodOverride`, `BranchSettings` (and order-service's `DeliveryTier`/`DeliveryConfig`; delivery pricing is now the flat `deliveryFee` + distance/min-order rules in `Settings`, exposed via `GET /settings/delivery-quote`).

### order-service (schema: orders, port 3014)

Purpose: orders and order lifecycle. Tables/reservations/delivery settings are **not** owned here (they live in Catalog); the Order row only snapshots `tableId`/`tableLabel`.

Models:

- `Order` — `number` (autoincrement, unique), `idempotencyKey` (unique), `customerId` (nullable for waiter walk-ins) + `customerName`/`customerPhone` snapshots, `type` (`DINE_IN | TAKEAWAY | DELIVERY`), `status`, `paymentStatus`, `tableId`/`tableLabel`, `partySize`, `prepTimeMinutes`, `heldUntil`, money fields (`subtotal`, `deliveryFee`, `tax`, `total` — server-computed), `addressId` + `deliveryAddressText`/`deliveryDistanceKm` snapshots, `pickupInstructions`, handover fields, `paymentId`
- `OrderItem` — `foodId`, `name` snapshot, `unitPrice` snapshot, `quantity`

Enums: `OrderStatus` (`PENDING, CONFIRMED, PREPARING, READY, COMPLETED, CANCELLED, SERVED, PICKED_UP, OUT_FOR_DELIVERY, DELIVERED`), `OrderType`, `PaymentStatus` (`UNPAID, PENDING, PAID, FAILED, EXPIRED, REFUNDED`).

Checkout rules: `DINE_IN` requires `tableId` or `reservationId`; `DELIVERY` requires a customer address (addressId, or lat/lng + address text); `TAKEAWAY` needs neither. Menu quantities are reserved atomically in Catalog before the order is created and released on cancel/delete. Cancelling releases stock; there is currently **no payment-result consumer in Order**, so a failed payment does not auto-release (known gap).

### kitchen-service (schema: kitchen, port 3016)

Models: `KitchenTicket` (order snapshot + status-driven workflow), `KitchenStation` (prep stations). No branch columns; station names are simply unique.

### payment-service (schema: payments, port 3015)

Models: `Payment` (1:1 with order via unique `orderId`, provider tx refs, amounts, statuses), `OrderSnapshot` (denormalized order copy for receipts), `CashSession` (single global open session — `findOpenSession` has no branch scope).

### reporting-service (schema: reporting, port 3020)

Models: daily aggregates maintained from domain events — `DailySales`, `BranchSales` (legacy name; now a single global row with `id = "global"`), `OrderStatistics`, `MenuItemSales`, `PaymentStatistics`, `InventoryAlerts` (legacy table; alerts now derive live from Catalog low-stock over HTTP, the table is unused for reads).

Access: report endpoints are `ADMIN`-only, except `GET /reports/dashboard/staff` which also allows `WAITER` and `CHEF` (operational counts, table list, low-stock alerts).

## Cross-service references (plain IDs + snapshots)

- `Order.customerId` → identity `User`; `Order.addressId` → identity `Address` (address text/distance snapshotted on the order)
- `OrderItem.foodId` → catalog `Food` (name/price snapshotted); quantity reserve/release over HTTP to Catalog
- `Order.tableId` → catalog `RestaurantTable` (label snapshotted); reservations fetched from Catalog at checkout
- `Review.foodId` (FK inside catalog), `Review.orderId`/`orderItemId` → order-service (eligibility verified over HTTP against `GET /orders/mine/completed-items`)
- `StockMovement.userId` → identity `User` (name snapshotted)
- `Payment.orderId` → order-service; `KitchenTicket.orderId` → order-service
- Reporting aggregates consume domain events; dashboards enrich via HTTP (Catalog low-stock/tables/menu counts, Order list) with graceful fallbacks

## Messaging infra (every service)

Each service schema also has `Outbox` and `Inbox` tables (transactional outbox + idempotent consumers). The Outbox still has a nullable `branchId` storage column from before the refactor; it is always written as `null` and carries no meaning. Domain events in `libs/contracts` have no `branchId` field.

## Removed services & orphan schemas

Deleted in the branchless refactor: `inventory-service`, `workforce-service`, `engagement-service`, `notification-service`. Their PostgreSQL schemas (`inventory`, `engagement`, `workforce`, `notification`) may still exist in a long-lived local database and can be dropped manually:

```sql
DROP SCHEMA IF EXISTS inventory CASCADE;
DROP SCHEMA IF EXISTS engagement CASCADE;
DROP SCHEMA IF EXISTS workforce CASCADE;
DROP SCHEMA IF EXISTS notification CASCADE;
```

Catalog absorbed their surviving concepts: ingredients/stock (ex-inventory), tables+reservations (ex-order), reviews (ex-engagement). Workforce (employees/shifts/attendance), loyalty/promotions, and notifications/socket push were removed entirely.
