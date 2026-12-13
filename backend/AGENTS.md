# AGENTS.md

## Microservices Architecture Rules

This is a NestJS microservices monorepo with **7 services**: `apps/api-gateway` (3000), `identity-service` (3011), `catalog-service` (3012), `order-service` (3014), `payment-service` (3015), `kitchen-service` (3016), `reporting-service` (3020), plus `libs/contracts`, `libs/common`, `libs/messaging`. The system is **branchless**: a single restaurant, one global menu/settings, no branches anywhere (no `branchId` in APIs or JWTs; the only remaining `branchId` is the interim nullable storage column on Outbox rows, always written as `null`). The original monolith was removed; git history is the only reference for legacy behavior.

### Roles (exactly four)

- `ADMIN` — users/roles, menu/categories/prices/quantities, ingredient stock, tables, reservations, reports, review moderation.
- `WAITER` — walk-in/dine-in/takeaway orders (no customer account required), tables, assist payments, track order status.
- `CHEF` — kitchen tickets and preparation status; view stock/low-stock and record stock movements (receive/waste/count/adjust).
- `CUSTOMER` — register/login, browse menu, own orders/payment/history, delivery addresses, reservations, reviews.

### Core Principles

- **No monolith** - The monolith and its schema were removed. If legacy behavior or response shapes are needed, consult git history, not the working tree.
- **Service isolation** - All services share one PostgreSQL database (`restaurant_ordering`), each owning its own PostgreSQL schema via the `?schema=<service>` connection parameter. Never read another service's schema or import its Prisma client.
- **Catalog owns restaurant data** - Catalog-service owns menu/categories, global settings (+ delivery quote), ingredients/stock movements, tables, reservations, and reviews. Order-service reserves/releases menu quantities atomically against Catalog (`POST /menu/:id/reserve|release`); `availableQuantity = null` on Food means unlimited.
- **Event-driven communication** - Services share data through events defined in libs/contracts. Keep local snapshots of data you need from other services.
- **HTTP calls with caution** - A direct HTTP call is allowed only when an answer is needed immediately. Always use a timeout.
- **Transactional outbox** - Publish events through a transactional outbox pattern. Consumers must be idempotent using an inbox pattern.
- **No network in transactions** - Never make network calls inside a database transaction.
- **Money handling** - Use Decimal for all monetary values. Prices and totals are computed on the server.
- **API compatibility** - Keep the documented route paths and response shapes (docs/api-map.md) so the frontend keeps working. The frontend talks only to the gateway (`VITE_API_GATEWAY_URL`, default `http://localhost:3000`).
- **Libraries purpose** - libs contain technical code and contracts only. No business logic that belongs in a service.
- **Security** - Never commit secrets. Add dependencies only when needed and explain why. The gateway strips spoofable identity headers and re-verifies HS256 JWTs; services re-check the JWT `globalRole` themselves.
- **Definition of done** - Done means `npx.cmd nest build <service>` (backend), `npm.cmd test` (backend vitest + frontend vitest), and `npm.cmd run build` (frontend) pass. If something is unclear, ask.
