# Open Questions — Resolved Decisions (Branchless Refactor)

This document records the decisions taken during the branchless, 4-role refactor and the later notification/payment hardening work. Items marked **[done]** are implemented; **[known gap]** items are accepted limitations; **[open]** items still need a product decision.

## 1. Branch model — REMOVED **[done]**

There is no branch model anymore. The restaurant is a single global operation: one menu, one settings row, one cash session, one reporting rollup. `Branch`, `BranchMembership`, `BranchFoodOverride`, `BranchSettings`, and every `branchId` API/JWT field were deleted. The only remnant is the nullable `Outbox.branchId` storage column (always written `null`).

## 2. Roles — exactly four **[done]**

`ADMIN`, `WAITER`, `CHEF`, `CUSTOMER`. `SUPER_ADMIN`/`BRANCH_MANAGER` were merged into `ADMIN`; Cashier was merged into `WAITER`; Inventory Clerk duties went to `ADMIN` (management) and `CHEF` (stock movements). Registration always creates `CUSTOMER`; only `ADMIN` can assign staff roles.

## 3. Stock reservation pattern **[done]**

Quantities are reserved **at order placement** via Catalog's atomic conditional decrement (`POST /menu/:id/reserve`, 409 on insufficient), and released on cancel/delete or when a payment fails/expires. `availableQuantity = null` means unlimited and is never decremented.

Order-service now consumes `payment.failed` and cancels the order plus releases reserved quantities. `PAYMENT_REFUNDED` leaves stock alone because a refund is a money-only reversal. Service-to-service reserve/release calls authenticate with the shared `x-internal-token` header instead of forwarding the customer JWT, so a `CUSTOMER` checkout can reserve stock without needing `ADMIN`/`WAITER`/`CHEF` roles.

## 4. Payment ↔ Order coupling **[done]**

Payment remains 1:1 with an order (unique `orderId`). Checkout creates the order first (reserving stock), then initiates the provider checkout; verification updates both payment and order payment status. The client-reported outcome is only a hint: the payment service resolves the final outcome through Chapa when configured, and falls back to the sandbox outcome only in `TEST`/`PAYMENT_SANDBOX` mode. Payment success auto-confirms `PENDING` orders; failure cancels them and releases stock. `POST /payments/:id/refund` (ADMIN) reverses a paid payment and emits `payment.refunded`.

## 5. Service consolidation **[done]**

- Inventory → absorbed into Catalog (`/inventory`, `/inventory/movements`). No recipes, automatic consumption, suppliers, purchase orders, or transfers.
- Tables + reservations → absorbed into Catalog (`/tables`, `/reservations`), consumed by Order at checkout. `GET /tables/available` returns tables that can seat a party, and checkout auto-assigns the smallest fitting table when `tableId` is omitted.
- Reviews → absorbed into Catalog (`/reviews`); eligibility verified against Order's completed-items endpoint; new reviews default to visible `APPROVED`, moderated by `ADMIN`.
- Workforce (employees/shifts/attendance) and Engagement (loyalty/promotions) → **removed**, no replacement.
- Notification → **restored as a first-class service** (port 3019, schema `notification`). It owns in-app notifications, delivery tracking, templates, an email provider abstraction with retry, and a Socket.IO `/notifications` namespace that the gateway proxies. This supersedes the earlier "removed entirely" decision: the PDF requires the service, and the frontend now has a bell + live toasts instead of polling.

## 6. Delivery pricing **[done]**

Flat `deliveryFee` from global Settings plus eligibility rules (`maxDeliveryDistanceKm`, `minDeliveryOrderAmount`), exposed as `GET /settings/delivery-quote?distanceKm=&amount=`. Distance tiers (`DeliveryTier`/`DeliveryConfig`) were removed. Restaurant coordinates live on Settings.

## 7. Reporting access **[done]**

Reports are `ADMIN`-only except `GET /reports/dashboard/staff` (ADMIN/WAITER/CHEF) for operational counts. Low-stock alerts derive live from Catalog over HTTP; the legacy `InventoryAlerts` table is no longer read. `avgOrderValue` is always recomputed as `totalSales / completedOrders` (never copied from the latest order), and `delivery.feesCollectedToday` sums the `deliveryFees` accumulated on completed orders since the `add_order_statistics_delivery_fees` migration (earlier days report 0). Dashboards also expose `dataAsOf` (latest processed-event watermark) for the eventual-consistency indicator.

## 8. Notification delivery **[done]**

- Events consumed: order placed/confirmed/ready/completed/cancelled, payment succeeded/failed/refunded, kitchen ticket ready, reservation created/cancelled, user registered.
- Each event becomes an in-app `Notification` row (recipient user or role broadcast) plus a `NotificationDelivery` row per channel. Email goes through `EMAIL_API_URL` when configured, otherwise a console provider logs the message; failures are retried up to `EMAIL_MAX_ATTEMPTS`.
- The notification service fetches the recipient's contact details from Identity's internal endpoint (`GET /api/internal/users/:id/contact`) using `INTERNAL_API_TOKEN`.
- Live delivery: Socket.IO namespace `/notifications`, JWT-authenticated, rooms `user:<id>` and `role:<ROLE>`. The gateway forwards `/socket.io` upgrades to port 3019.

## 9. Known gaps / future work **[open]**

- `POST /orders/cleanup-holds` (WAITER) releases expired dine-in holds: it asks Catalog for expired reservations/tables and cancels those still awaiting payment.
- Chef dashboard kitchen queues come from the staff dashboard's order-status lists; a dedicated kitchen-ticket feed per station is future work.
- Orphan DB schemas from removed services (`inventory`, `engagement`, `workforce`) can be dropped manually on long-lived databases (see schema-split.md).
- Redis is used by Catalog service only, as an optional menu/categories cache (`REDIS_URL`); when unset or unreachable the service works without caching. The infra compose file already runs Redis on 6379.
