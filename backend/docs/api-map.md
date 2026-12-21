# API Route Mapping

All routes are served under the global `/api` prefix and reached through the gateway (`http://localhost:3000`). The first segment selects the upstream service (see [gateway.md](gateway.md)). The system is branchless: no route takes a `branchId`, and JWTs carry only `{ sub, email, globalRole }` with `globalRole ∈ ADMIN | WAITER | CHEF | CUSTOMER`.

## Identity (port 3011)

| Path | Method | Roles | Notes |
|------|--------|-------|-------|
| `/auth/register` | POST | Public | Always creates a `CUSTOMER` |
| `/auth/login` | POST | Public | Returns JWT |
| `/auth/logout` | POST | Authenticated | Stateless — client deletes token |
| `/auth/me` | GET | Authenticated | Current user |
| `/auth/me` | PATCH | Authenticated | Update profile |
| `/auth/me/avatar` | POST/PATCH | Authenticated | Upload avatar |
| `/auth/me/avatar` | DELETE | Authenticated | Remove avatar |
| `/auth/password` | POST | Authenticated | Change password |
| `/users` | GET | ADMIN | List users |
| `/users` | POST | ADMIN | Create user with any of the 4 roles |
| `/users/:id` | PATCH | ADMIN | Update user (role/active) |
| `/users/:id` | DELETE | ADMIN | Delete user |
| `/addresses` | GET/POST | Authenticated (CUSTOMER) | Own delivery addresses |
| `/addresses/:id` | GET/PATCH/DELETE | Owner | |
| `/addresses/:id/default` | PATCH | Owner | Set default address |

## Catalog (port 3012)

| Path | Method | Roles | Notes |
|------|--------|-------|-------|
| `/menu` | GET | Public | Paginated list (`page`, `limit`, `categoryId`, `isAvailable`, `search`) |
| `/menu/:id` | GET | Public | |
| `/menu` | POST | ADMIN | Create item (`availableQuantity`: null = unlimited) |
| `/menu/:id` | PATCH | ADMIN | Update item details; availability is not changed here |
| `/menu/:id/manual-availability` | PATCH | CHEF | `{ isManuallyAvailable }` — only the chef can change availability |
| `/menu/:id/image` | POST | ADMIN | Multipart image upload |
| `/menu/:id/reserve` | POST | Authenticated | Atomic decrement; 404 missing, 409 unavailable/insufficient |
| `/menu/:id/release` | POST | Authenticated | Increment (no-op when unlimited) |
| `/menu/:id` | DELETE | ADMIN | |
| `/categories` | GET | Public | |
| `/categories` | POST/PATCH/DELETE | ADMIN | `name`, `orderIndex`, `isActive` |
| `/settings` | GET | Public | Global settings singleton |
| `/settings` | PATCH | ADMIN | |
| `/settings/delivery-quote` | GET | Public | `?distanceKm=&amount=` → `{ eligible, reason?, deliveryFee, distanceKm, amount, maxDeliveryDistanceKm, minDeliveryOrderAmount }` |
| `/inventory` | GET | ADMIN, CHEF | List ingredients (`search`, `stockStatus`, `status`) |
| `/inventory/low-stock` | GET | ADMIN, CHEF | Stock ≤ minimum |
| `/inventory/movements` | GET | ADMIN, CHEF | Stock ledger |
| `/inventory` | POST | ADMIN | Create ingredient |
| `/inventory/:id` | GET | ADMIN, CHEF | |
| `/inventory/:id` | PATCH | ADMIN | |
| `/inventory/:id/status` | PATCH | ADMIN | Toggle active |
| `/inventory/:id` | DELETE | ADMIN | |
| `/inventory/:id/receive` `/waste` `/count` `/adjust` | POST | ADMIN, CHEF | Stock movements (receive/waste/count/adjust) |
| `/tables` | GET | Public | |
| `/tables/available` | GET | Public | `?partySize=&at=` — tables free for that party/time |
| `/tables` | POST/PATCH | ADMIN | |
| `/tables/:id/status` | PATCH | WAITER | Manual status change (available/occupied/reserved/cleaning) |
| `/tables/:id/occupancy` | PATCH | ADMIN, WAITER (also Order Service via `x-internal-token`) | `{ orderId, occupied }` — occupies on order confirm, releases on complete/cancel only if that order owns the table |
| `/tables/:id` | DELETE | ADMIN | |
| `/reservations*` | — | Internal only | Not routed through the gateway. Created/updated by Order Service via `x-internal-token` during dine-in checkout; standalone reservation CRUD is no longer exposed |

Reservations are internal table-hold records tied to a dine-in order (`orderId`). `POST /api/orders` creates the reservation (auto-assigned or selected table), order confirmation marks it `CONFIRMED`, and order completion/cancellation releases it.
| `/reviews/food/:foodId` | GET | Public | Approved reviews for a dish |
| `/reviews/summary/:foodId` | GET | Public | `{ averageRating, totalReviews, ratingDistribution }` |
| `/reviews` | GET | ADMIN | Moderation list (`status`, `foodId`, `rating`, pagination) |
| `/reviews` | POST | CUSTOMER | Requires eligible completed order item (`foodId`+`orderId`+`orderItemId`) |
| `/reviews/my` | GET | CUSTOMER | Own reviews |
| `/reviews/eligible-items` | GET | CUSTOMER | Completed-order items not yet reviewed for this user |
| `/reviews/:id` | GET/PATCH/DELETE | Owner (ADMIN for moderation read) | |
| `/reviews/:id/moderate` | PATCH | ADMIN | `{ isHidden, moderationReason? }` |

## Order (port 3014)

| Path | Method | Roles | Notes |
|------|--------|-------|-------|
| `/orders` | GET | WAITER, CHEF, ADMIN | Staff list (`page`, `limit`, `status`) |
| `/orders/mine` | GET | CUSTOMER | Own orders |
| `/orders/mine/completed-items` | GET | CUSTOMER | Flat `[{ orderId, orderItemId, foodId }]` for review eligibility |
| `/orders` | POST | CUSTOMER, WAITER | Checkout. `DINE_IN` reserves a table and records an order-linked reservation: the selected `tableId` is capacity/availability checked, or the smallest suitable free table is auto-assigned when `tableId` is omitted. `DELIVERY` requires address and is customer-only (waiters get 403); waiter walk-ins use `customerId: null` + name/phone. Quantities reserved in Catalog atomically |
| `/orders/:id` | GET | Owner staff/CUSTOMER | |
| `/orders/:id/status` | PATCH | WAITER, CHEF | Per-role transition matrix: CHEF only →PREPARING/→READY; WAITER confirm/cancel/serve/handover progression. ADMIN is read-only for orders |
| `/orders/:id/handover` | PATCH | WAITER | Pickup/delivery handover |
| `/orders/:id/cancel` | POST | Owner/WAITER | Releases reserved quantities |
| `/orders/:id/table` | PATCH | WAITER | Assign table snapshot (`tableId`) |
| `/orders/cleanup-holds` | POST | WAITER | Releases expired dine-in holds (tables + reservations) |

## Kitchen (port 3016)

| Path | Method | Roles | Notes |
|------|--------|-------|-------|
| `/tickets` | GET | CHEF, ADMIN | Kitchen tickets (paginated, `?status=&tableId=`) |
| `/tickets/station/:stationId` | GET | CHEF, ADMIN | Tickets routed to a station |
| `/tickets/:id` | GET | CHEF, ADMIN | Single ticket with items |
| `/tickets` | POST | CHEF | Manual ticket creation (normally event-created) |
| `/tickets/:id` | PATCH | CHEF | Update status/priority/notes |
| `/tickets/:id/start` `/complete` `/serve` `/cancel` | PATCH | CHEF | Accept → ready (emits `kitchen.ticket-ready`) → served/cancel |
| `/tickets/:id/items/:itemId/start` `/complete` `/cancel` | PATCH | CHEF | Per-item preparation status |
| `/stations` | GET | CHEF, ADMIN | Prep stations (read-only; used by the chef ticket station filter). Station admin CRUD was removed from the UI and API |

Tickets are also created/consumed from order events (`ORDER_CONFIRMED`/`ORDER_CANCELLED`) via RabbitMQ.

## Payment (port 3015)

| Path | Method | Roles | Notes |
|------|--------|-------|-------|
| `/payments/order/:orderId/initiate` | POST | Authenticated | Start provider (Chapa) checkout |
| `/payments/:id/verify` | POST | Authenticated | Verify payment (`SUCCESS|FAILED|CANCELLED|EXPIRED` optional). With an outcome it is a sandbox hint only when `PAYMENT_SANDBOX=true`; real mode always settles from the provider result. Without an outcome (return-to-tracking check) an unavailable provider leaves the payment PENDING. `transactionRef`, if sent, must match the stored `tx_ref`. Success auto-confirms a pending order; failure cancels it and releases stock |
| `/payments/:id/refund` | POST | ADMIN | Refund a paid payment; emits `payment.refunded` |
| `/payments/verify/:txRef` | GET | Authenticated | Provider-only verification by stored `tx_ref` (no client outcome) |
| `/payments` | GET | WAITER, ADMIN | List payments; optional `status` filter. The staff/admin UI also filters the loaded history by status, method, and search |
| `/payments` | POST | WAITER | Record an in-person payment |
| `/payments/webhook/chapa` | POST | Public (signature header) | `x-chapa-signature` / `chapa-signature` |
| `/cash-sessions/open` | POST | WAITER, ADMIN | Open the single global session |
| `/cash-sessions/current` | GET | WAITER, ADMIN | |
| `/cash-sessions/:id/close` | POST | WAITER, ADMIN | |

## Reporting (port 3020)

All endpoints require JWT. Everything is `ADMIN`-only except the staff dashboard.

| Path | Method | Roles | Notes |
|------|--------|-------|-------|
| `/reports/overview` | GET | ADMIN | Sales overview vs previous period |
| `/reports/dashboard/admin` | GET | ADMIN | Rich admin dashboard (`?period=daily|weekly|monthly`) |
| `/reports/dashboard/staff` | GET | ADMIN, WAITER, CHEF | Operational counts, orders by status, tables, low-stock alerts |
| `/reports/sales/daily` `/sales/branch` `/sales/trend` | GET | ADMIN | Daily sales / global rollup / trend |
| `/reports/orders/statistics` | GET | ADMIN | Daily order statistics |
| `/reports/menu/sales` `/menu/top` `/menu/least` `/menu/categories` | GET | ADMIN | Menu performance (`limit` on top/least) |
| `/reports/payments/statistics` `/payments/summary` | GET | ADMIN | Payment analytics |
| `/reports/inventory/alerts` `/inventory/alerts/summary` | GET | ADMIN | Derived live from Catalog low-stock |

Filters (`ReportFilterDto`): `startDate`, `endDate` query params (default last 30 days).

## Notification (port 3019)

All endpoints require JWT and only return the caller's own notifications (role broadcasts are resolved per user).

| Path | Method | Roles | Notes |
|------|--------|-------|-------|
| `/notifications` | GET | Authenticated | `?unreadOnly=&limit=&offset=` |
| `/notifications/unread-count` | GET | Authenticated | `{ count }` |
| `/notifications/:id/read` | PATCH | Owner | Mark one as read |
| `/notifications/read-all` | PATCH | Authenticated | Mark all as read |

Socket.IO: namespace `/notifications` (through the gateway at `/socket.io`), JWT passed as `auth.token`. The service joins rooms `user:<id>` and `role:<ROLE>` and pushes `notification` events.

## Internal service endpoints (not exposed by the gateway)

| Path | Method | Auth | Notes |
|------|--------|------|-------|
| `identity:3011 /api/internal/users/:id/contact` | GET | `x-internal-token` | Contact details for notification delivery and Order Service handover staff names |
| `catalog:3012 /api/tables/:id/occupancy` | PATCH | `x-internal-token` | Dine-in table occupancy sync from Order Service lifecycle |

## Removed routes

Deleted with their services/models — do not call: `/branches/*`, `/menu/:id/branch-override`, `/settings/branch/:id`, `/suppliers/*`, `/purchase-orders/*`, `/transfers/*`, `/delivery/config|tiers/*` (use `/settings/delivery-quote`), `/employees/*`, `/shifts/*`, `/attendance/*`, `/loyalty/*`, `/promotions/*`. The frontend composes the reports analytics view from `/reports/overview`, `/reports/orders/statistics`, `/reports/menu/*` and Catalog `/inventory` + `/inventory/movements`.
