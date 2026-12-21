# Restaurant Ordering System — Runbook

Branchless architecture: 7 backend services (gateway + 6 domain services + notification), 4 roles
(`ADMIN`, `WAITER`, `CHEF`, `CUSTOMER`), one PostgreSQL database with per-service schemas.
See `backend/docs/` for the gateway, API map, schema split, and resolved decisions.

## Prerequisites

- Node.js 20+ (use `npm.cmd` on Windows PowerShell — `npm.ps1` is blocked by execution policy)
- PostgreSQL 15+ and RabbitMQ 3.12+ (Docker Desktop is convenient, but any local install works)

## Ports

| Component | Port |
|---|---|
| API Gateway | 3000 |
| Identity | 3011 |
| Catalog | 3012 |
| Order | 3014 |
| Payment | 3015 |
| Kitchen | 3016 |
| Notification | 3019 |
| Reporting | 3020 |
| Frontend (Vite) | 5173 |
| PostgreSQL | 5433 |
| RabbitMQ | 5672 (management 15672) |

There are no services on 3013/3017/3018 — inventory, workforce, and engagement were
removed; Catalog owns menu/stock/tables/reservations/reviews and Notification is back on 3019.
Redis is used by the Catalog service as an optional menu cache (`REDIS_URL`, `backend/apps/catalog-service/.env.example`); without it the catalog still works, just uncached.

## One-time setup

From the repository root:

```powershell
# 1. Infrastructure (PostgreSQL + RabbitMQ + Redis for the catalog menu cache)
docker compose -f backend/docker-compose.infra.yml up -d

# 2. Install dependencies
npm.cmd install --prefix backend
npm.cmd install --prefix frontend

# 3. Copy each service env file and adjust secrets/ports
#    backend/apps/<service>/.env.example -> .env
```

Each service reads its own `.env` (`backend/apps/<service>/.env`) with `DATABASE_URL`
(pointing at `restaurant_ordering` with `?schema=<service>`), `JWT_SECRET`, and
`RABBITMQ_URL`. `JWT_SECRET` must be identical across services; the gateway returns
503 on protected routes without it. Every service also needs `INTERNAL_API_TOKEN`
(shared) for service-to-service calls.

Generate Prisma clients and apply migrations per service (example for catalog):

```powershell
cd backend
$env:DATABASE_URL="postgresql://postgres:devpostgres@localhost:5433/restaurant_ordering?schema=catalog"
npx.cmd prisma migrate deploy --config apps/catalog-service/prisma.config.ts
```

Repeat for `identity` (schema `identity`), `orders` (schema `orders`), `payment`,
`kitchen`, `reporting`, and `notification` (schema = service name).

Seed demo data (fixed IDs shared between catalog/order seeds):

```powershell
npm.cmd --prefix backend run seed:catalog-order   # catalog + order demo data
# identity demo users are seeded by the identity service seed:
# admin@habesha.com (ADMIN), waiter@habesha.com (WAITER),
# chef@habesha.com (CHEF), dawit@email.com (CUSTOMER) — password123
```

## Running everything

One command builds and starts all 8 backend services plus the frontend:

```powershell
node backend/scripts/start-all.mjs        # from repository root
node scripts/start-all.mjs                # from backend/
```

Equivalent: `npm.cmd start` (root) or `npm.cmd run start:all` (backend/).

Options:

```powershell
node backend/scripts/start-all.mjs --dev            # hot-reload mode (dev-service.mjs per service)
node backend/scripts/start-all.mjs --skip-infra     # do not touch Docker infrastructure
node backend/scripts/start-all.mjs --skip-frontend  # backend services only
node backend/scripts/start-all.mjs --only=gateway,identity,notification,frontend
```

Press `Ctrl+C` to stop everything. The script builds into `backend/.run/` and does
**not** run migrations — do the one-time setup first.

Individual services (hot reload):

```powershell
npm.cmd --prefix backend run start:dev:gateway
npm.cmd --prefix backend run start:dev:identity
npm.cmd --prefix backend run start:dev:catalog
npm.cmd --prefix backend run start:dev:order
npm.cmd --prefix backend run start:dev:payment
npm.cmd --prefix backend run start:dev:kitchen
npm.cmd --prefix backend run start:dev:notification
npm.cmd --prefix backend run start:dev:reporting
```

Frontend only: `npm.cmd run dev --prefix frontend` → http://localhost:5173
(it talks only to the gateway via `VITE_API_GATEWAY_URL`, default `http://localhost:3000`).

### Payments in development

`PAYMENT_SANDBOX=true` in `backend/apps/payment-service/.env` makes the in-app
`/chapa-checkout/:orderId/:txRef` page authoritative: the client-reported outcome is
used when Chapa verification is unavailable in `TEST`. Without a valid Chapa key the
gateway falls back to the same in-app test checkout. Keep this `false` in production.

## Maintenance scripts

Both scripts use the shared database and are safe to re-run. They only touch
bookkeeping/aggregate data, never the order, payment, or catalog source tables.

```powershell
# Empty the reporting snapshot (DailySales, BranchSales, statistics, Inbox/Outbox)
node backend/scripts/reset-reporting.mjs --yes

# Drop schemas left by removed services and abandoned migration folders
node backend/scripts/drop-orphan-schemas.mjs --yes
```

Reporting is event-driven, so after a reset the dashboards stay empty until new
orders/payments produce events. See `backend/docs/schema-split.md` for the list of
orphan schemas and why they exist.

## Verify

```powershell
# Backend: typecheck/build every service + run all tests
npm.cmd --prefix backend exec nest build api-gateway
npm.cmd --prefix backend exec nest build identity-service
npm.cmd --prefix backend exec nest build catalog-service
npm.cmd --prefix backend exec nest build order-service
npm.cmd --prefix backend exec nest build kitchen-service
npm.cmd --prefix backend exec nest build payment-service
npm.cmd --prefix backend exec nest build notification-service
npm.cmd --prefix backend exec nest build reporting-service
npm.cmd --prefix backend test        # vitest

# Frontend
npm.cmd --prefix frontend run build  # tsc -b && vite build
npm.cmd --prefix frontend test       # vitest

# Gateway health (when the stack is running)
# GET http://localhost:3000/api/health
```

Alt-port smoke test: each service honors the `PORT` environment variable, so you can
start a second instance (e.g. gateway on 3100, catalog on 3112) without disturbing a
running stack, then point `VITE_API_GATEWAY_URL` at it.

## Troubleshooting

- **`npm.ps1` blocked** — use `npm.cmd` everywhere in PowerShell.
- **Gateway 503 on protected routes** — `JWT_SECRET` is unset in the gateway env.
- **401 loops in the frontend** — the token expired; the client clears the session and
  the auth guard redirects to `/login`. Tokens are stateless (valid until `exp`).
- **Menu item shows unavailable after ordering the last quantity** — expected:
  `availableQuantity` reached 0. Admins can restock via the menu form or
  `PATCH /menu/:id`; `null` quantity means unlimited.
- **Dine-in order fails with "Selected table is not currently available"** — checkout
  accepts an optional `tableId`; when omitted the cart auto-assigns the smallest free
  table that fits the party. If no suitable table is free, free a table or increase its
  capacity; reservations are internal to dine-in orders and are not managed separately.
- **`Catalog reserve returned 403`** — a service-to-service call is missing or has the
  wrong `INTERNAL_API_TOKEN`; all services must share the same value.
- **Notifications never arrive** — check `RABBITMQ_URL`, the notification service health
  at `http://localhost:3019/api/health`, and that the gateway forwards `/socket.io`.
- **Stale `inventory`/`engagement`/`workforce`/`*_mig` schemas in the DB** — harmless
  leftovers from removed services and abandoned migration folders; remove them with
  `node backend/scripts/drop-orphan-schemas.mjs --yes` (see `backend/docs/schema-split.md`).
- **Reporting dashboard shows numbers from an earlier test run** — reset the derived
  snapshot with `node backend/scripts/reset-reporting.mjs --yes`; new events repopulate it.

## Known gaps

- `POST /orders/cleanup-holds` (WAITER) releases expired dine-in holds via Catalog.
- Reporting `delivery.feesCollectedToday` sums delivery fees accumulated from completed-order events (0 for days before the delivery-fees migration).
- Kitchen stations are auto-seeded and read-only (`GET /stations`) for ticket routing and
  the chef station filter; there is no station management UI or CRUD API.
- `EMAIL_API_URL` is optional; without it the notification service logs email to the
  console instead of sending it.
