# Restaurant Ordering System

A branchless restaurant ordering platform built as a NestJS microservices monorepo with a
React frontend. One restaurant, one global menu and settings, four roles, seven business
services behind an API gateway.

## Services

| Service | Port | Owns |
|---|---|---|
| API Gateway | 3000 | JWT verification, rate limiting, reverse proxy, Socket.IO upgrade proxy |
| Identity | 3011 | Users, auth, addresses, demo seeding, internal contact lookup |
| Catalog | 3012 | Menu/categories, settings, ingredients/stock, tables, reservations, reviews |
| Order | 3014 | Orders, checkout, stock reservation orchestration, lifecycle |
| Payment | 3015 | Payments, Chapa integration, cash sessions, refunds |
| Kitchen | 3016 | Kitchen tickets and prep stations |
| Notification | 3019 | In-app notifications, email delivery, templates, Socket.IO push |
| Reporting | 3020 | Daily sales, order/payment/menu statistics, dashboards |
| Frontend | 5173 | React + Vite UI for ADMIN, WAITER, CHEF, CUSTOMER |

Each service owns a PostgreSQL schema (`identity`, `catalog`, `orders`, `payment`,
`kitchen`, `notification`, `reporting`) in the shared `restaurant_ordering` database.
Services communicate through RabbitMQ events (transactional outbox + idempotent inbox)
and, only when an immediate answer is required, direct HTTP with a timeout.

## Roles

- **ADMIN** — users/roles, menu/prices/quantities, stock, tables, reports,
  review moderation, refunds.
- **WAITER** — walk-in/dine-in/takeaway orders, tables, payments assistance, order status.
- **CHEF** — kitchen tickets, preparation status, stock movements.
- **CUSTOMER** — register/login, browse menu, own orders/payment/history, addresses,
  reviews.

Dine-in table reservations are not a standalone screen; they are created internally
whenever a dine-in order is placed and released when the order completes or cancels.

## Quick start

```powershell
npm.cmd install --prefix backend
npm.cmd install --prefix frontend

# PostgreSQL on 5433 + RabbitMQ on 5672 (Redis on 6379 is an optional menu cache)
docker compose -f backend/docker-compose.infra.yml up -d

# Apply per-service migrations and seed demo data — see RUNBOOK.md
node backend/scripts/start-all.mjs
```

Frontend: http://localhost:5173 · Gateway health: http://localhost:3000/api/health

Demo accounts (password `password123`): `admin@habesha.com` (ADMIN),
`waiter@habesha.com` (WAITER), `chef@habesha.com` (CHEF), `dawit@email.com` (CUSTOMER).

See [RUNBOOK.md](RUNBOOK.md) for setup, migrations, verification, and troubleshooting, and
`backend/docs/` for the gateway design, API map, schema split, and resolved decisions.

## Tests

```powershell
npm.cmd --prefix backend test        # vitest unit/integration
npm.cmd --prefix frontend test       # vitest + Testing Library
npm.cmd --prefix frontend run build  # tsc -b && vite build
```
