# Open Questions — Resolved Decisions (Branchless Refactor)

This document records the decisions taken during the branchless, 4-role refactor. Items marked **[done]** are implemented; **[known gap]** items are accepted limitations; **[open]** items still need a product decision.

## 1. Branch model — REMOVED **[done]**

There is no branch model anymore. The restaurant is a single global operation: one menu, one settings row, one cash session, one reporting rollup. `Branch`, `BranchMembership`, `BranchFoodOverride`, `BranchSettings`, and every `branchId` API/JWT field were deleted. The only remnant is the nullable `Outbox.branchId` storage column (always written `null`).

## 2. Roles — exactly four **[done]**

`ADMIN`, `WAITER`, `CHEF`, `CUSTOMER`. `SUPER_ADMIN`/`BRANCH_MANAGER` were merged into `ADMIN`; Cashier was merged into `WAITER`; Inventory Clerk duties went to `ADMIN` (management) and `CHEF` (stock movements). Registration always creates `CUSTOMER`; only `ADMIN` can assign staff roles.

## 3. Stock reservation pattern **[done, with gap]**

Quantities are reserved **at order placement** via Catalog's atomic conditional decrement (`POST /menu/:id/reserve`, 409 on insufficient), and released on cancel/delete. `availableQuantity = null` means unlimited and is never decremented.

**[known gap]** There is no payment-result consumer in Order-service: if a payment later fails, reserved quantities are not auto-released (the customer/waiter cancelling the order does release them). Wiring a `PAYMENT_FAILED` consumer that cancels/releases is the recommended follow-up.

## 4. Payment ↔ Order coupling **[done]**

Payment remains 1:1 with an order (unique `orderId`). Checkout creates the order first (reserving stock), then initiates the provider checkout; verification updates both payment and order payment status.

## 5. Service consolidation **[done]**

- Inventory → absorbed into Catalog (`/inventory`, `/inventory/movements`). No recipes, automatic consumption, suppliers, purchase orders, or transfers.
- Tables + reservations → absorbed into Catalog (`/tables`, `/reservations`), consumed by Order at checkout.
- Reviews → absorbed into Catalog (`/reviews`); eligibility verified against Order's completed-items endpoint; new reviews default to visible `APPROVED`, moderated by `ADMIN`.
- Workforce (employees/shifts/attendance), Engagement (loyalty/promotions), Notification (incl. Socket.IO) → **removed entirely**, no replacement. The frontend removed the corresponding pages, bell, and socket client; dashboards poll instead.

## 6. Delivery pricing **[done]**

Flat `deliveryFee` from global Settings plus eligibility rules (`maxDeliveryDistanceKm`, `minDeliveryOrderAmount`), exposed as `GET /settings/delivery-quote?distanceKm=&amount=`. Distance tiers (`DeliveryTier`/`DeliveryConfig`) were removed. Restaurant coordinates live on Settings.

## 7. Reporting access **[done]**

Reports are `ADMIN`-only except `GET /reports/dashboard/staff` (ADMIN/WAITER/CHEF) for operational counts. Low-stock alerts derive live from Catalog over HTTP; the legacy `InventoryAlerts` table is no longer read. `delivery.feesCollectedToday` in dashboards is reported as `0` because daily aggregates do not separate delivery fees.

## 8. Known gaps / future work **[open]**

- Payment-failure stock release (see §3).
- `POST /orders/cleanup-holds` is a stub returning `{ releasedTables: 0 }` (table holds moved to Catalog; expiry handling not needed yet).
- Chef dashboard kitchen queues come from the staff dashboard's order-status lists; a dedicated kitchen-ticket feed per station is future work.
- Orphan DB schemas (`inventory`, `engagement`, `workforce`, `notification`) can be dropped manually on long-lived databases (see schema-split.md).
