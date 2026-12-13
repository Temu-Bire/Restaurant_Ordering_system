# Restaurant Ordering System — Runbook

Branchless architecture: 7 backend services (gateway + 6 domain services), 4 roles
(`ADMIN`, `WAITER`, `CHEF`, `CUSTOMER`), one PostgreSQL database with per-service schemas.
See `backend/docs/` for the gateway, API map, and schema split.

## Prerequisites

- Node.js 20+ (use `npm.cmd` on Windows PowerShell — `npm.ps1` is blocked by execution policy)
- Docker Desktop (for PostgreSQL, RabbitMQ, Redis) — or run the infra containers yourself

## Ports

| Component | Port |
|---|---|
| API Gateway | 3000 |
| Identity | 3011 |
| Catalog | 3012 |
| Order | 3014 |
| Payment | 3015 |
| Kitchen | 3016 |
| Reporting | 3020 |
| Frontend (Vite) | 5173 |
| PostgreSQL | 5433 |
| RabbitMQ | 5672 (management 15672) |
| Redis | 6379 |

There are no services on 3013/3017/3018/3019 — inventory, workforce, engagement, and
notification were removed; Catalog now owns menu/stock/tables/reservations/reviews.

## One-time setup

From the repository root:

```powershell
# 1. Infrastructure (PostgreSQL, RabbitMQ, Redis)
docker compose -f backend/docker-compose.infra.yml up -d

# 2. Install dependencies
npm.cmd install --prefix backend
npm.cmd install --prefix frontend

# 3. Generate Prisma clients + apply migrations (per service)
#    Each service has its own client output, e.g.:
npm.cmd --prefix backend exec prisma generate --help   # see backend/AGENTS.md
```

Each service reads its own `.env` (`backend/apps/<service>/.env`) with `DATABASE_URL`
(pointing at `restaurant_ordering` with `?schema=<service>`), `JWT_SECRET`, and
`RABBITMQ_URL`. The gateway additionally needs `JWT_SECRET` (protected routes return
503 without it) and honors `*_SERVICE_URL` overrides plus `GATEWAY_*` limits
(see `backend/docs/gateway.md`).

Seed demo data (fixed IDs shared between catalog/order seeds):

```powershell
npm.cmd --prefix backend run seed:catalog-order   # catalog + order demo data
# identity demo users are seeded by the identity service seed:
# admin@habesha.com (ADMIN), waiter@habesha.com (WAITER),
# chef@habesha.com (CHEF), dawit@email.com (CUSTOMER)
```

## Running everything

One command builds and starts all 7 backend services plus the frontend:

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
node backend/scripts/start-all.mjs --only=gateway,identity,frontend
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
npm.cmd --prefix backend run start:dev:reporting
```

Frontend only: `npm.cmd run dev --prefix frontend` → http://localhost:5173
(it talks only to the gateway via `VITE_API_GATEWAY_URL`, default `http://localhost:3000`).

## Verify

```powershell
# Backend: build every service + run all tests
npm.cmd --prefix backend exec nest build api-gateway
npm.cmd --prefix backend exec nest build identity-service
npm.cmd --prefix backend exec nest build catalog-service
npm.cmd --prefix backend exec nest build order-service
npm.cmd --prefix backend exec nest build kitchen-service
npm.cmd --prefix backend exec nest build payment-service
npm.cmd --prefix backend exec nest build reporting-service
npm.cmd --prefix backend test        # vitest (23 files / 106 tests)

# Frontend
npm.cmd --prefix frontend run build  # tsc -b && vite build
npm.cmd --prefix frontend test       # vitest (4 files / 15 tests)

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
- **Dine-in order fails with "table required"** — checkout requires a `tableId` or
  `reservationId` for `DINE_IN` (the cart auto-assigns the first available table).
- **Stale `inventory`/`engagement`/`workforce`/`notification` schemas in the DB** —
  harmless leftovers from removed services; drop them manually if desired
  (see `backend/docs/schema-split.md`).

## Known gaps

- Payment failure does not auto-release reserved menu quantities (no payment-result
  consumer in Order yet; cancelling the order releases stock). See
  `backend/docs/open-questions.md`.
- `POST /orders/cleanup-holds` is a stub returning `{ releasedTables: 0 }`.
