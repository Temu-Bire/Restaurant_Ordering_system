# Restaurant Ordering System - Runbook

## Prerequisites
- Node.js 20+
- Docker Desktop (for PostgreSQL, RabbitMQ, Redis)
- pnpm or npm

## Quick Start (All Services)

### One Command (Recommended)

From the repository root, after the one-time setup below (`npm install` in `backend/` and `frontend/`, Prisma generate + migrations):

```bash
node backend/scripts/start-all.mjs    # from repository root
node scripts/start-all.mjs            # from backend/
```

Equivalent forms:

```bash
npm start            # from repository root
npm run start:all    # from repository root or from backend/
```

This single command:

1. Starts infrastructure via Docker (`docker compose -f backend/docker-compose.infra.yml up -d`) — PostgreSQL, RabbitMQ, Redis
2. Builds all 11 backend services into `backend/.run/`
3. Starts every service (gateway on 3000, identity–reporting on 3011–3020) with prefixed logs in the same terminal
4. Starts the frontend (`npm run dev`, http://localhost:5173)

Press `Ctrl+C` to stop everything.

Options:

```bash
node backend/scripts/start-all.mjs --dev             # hot-reload mode (scripts/dev-service.mjs per service)
node backend/scripts/start-all.mjs --skip-infra      # do not touch Docker infrastructure
node backend/scripts/start-all.mjs --skip-frontend   # backend services only
node backend/scripts/start-all.mjs --only=gateway,identity,frontend
```

> First run still needs the one-time setup in steps 1–2 below (install dependencies, generate Prisma clients, run migrations). The script builds and runs the services but does not run migrations.

### 1. Start Infrastructure
```bash
cd backend
docker compose -f docker-compose.infra.yml up -d
```
This starts:
- PostgreSQL on `localhost:5433` (database: `restaurant_ordering`)
- RabbitMQ on `localhost:5672` (management UI: `localhost:15672`)
- Redis on `localhost:6379`

### 2. Generate Prisma Clients & Run Migrations
```bash
cd backend

# Generate all Prisma clients
npx prisma generate --schema=apps/identity-service/prisma/schema.prisma
npx prisma generate --schema=apps/catalog-service/prisma/schema.prisma
npx prisma generate --schema=apps/order-service/prisma/schema.prisma
npx prisma generate --schema=apps/kitchen-service/prisma/schema.prisma
npx prisma generate --schema=apps/workforce-service/prisma/schema.prisma
npx prisma generate --schema=apps/payment-service/prisma/schema.prisma
npx prisma generate --schema=apps/inventory-service/prisma/schema.prisma
npx prisma generate --schema=apps/engagement-service/prisma/schema.prisma
npx prisma generate --schema=apps/notification-service/prisma/schema.prisma
npx prisma generate --schema=apps/reporting-service/prisma/schema.prisma

# Run migrations for each service
npx prisma migrate deploy --schema=apps/identity-service/prisma/schema.prisma
npx prisma migrate deploy --schema=apps/catalog-service/prisma/schema.prisma
npx prisma migrate deploy --schema=apps/order-service/prisma/schema.prisma
npx prisma migrate deploy --schema=apps/kitchen-service/prisma/schema.prisma
npx prisma migrate deploy --schema=apps/workforce-service/prisma/schema.prisma
npx prisma migrate deploy --schema=apps/payment-service/prisma/schema.prisma
npx prisma migrate deploy --schema=apps/inventory-service/prisma/schema.prisma
npx prisma migrate deploy --schema=apps/engagement-service/prisma/schema.prisma
npx prisma migrate deploy --schema=apps/notification-service/prisma/schema.prisma
npx prisma migrate deploy --schema=apps/reporting-service/prisma/schema.prisma
```

### 2b. Seed Catalog & Order Demo Data (optional)

Idempotent seeds (safe to re-run) creating at least 3 rows in every business
table of the Catalog and Order services. `Settings` is a singleton (1 row by
design); `Outbox`/`Inbox` are runtime infra tables and are not seeded.

```bash
cd backend
npm.cmd run seed:catalog       # Branch, Category, Food, BranchFoodOverride, BranchSettings, Settings
npm.cmd run seed:order         # Order, OrderItem, RestaurantTable, Reservation, DeliveryTier, DeliveryConfig
npm.cmd run seed:catalog-order # both
```

`backend/apps/catalog-service/prisma/seed.mjs` and
`backend/apps/order-service/prisma/seed.mjs` use fixed demo UUIDs. Branch IDs
match the identity demo users' branch memberships
(`11111111-1111-4111-8111-111111111111` = Main Branch).

### 3. Build All Services
```bash
cd backend

# Build using custom script (outputs to .run/)
node scripts/build-service.mjs identity-service
node scripts/build-service.mjs catalog-service
node scripts/build-service.mjs order-service
node scripts/build-service.mjs kitchen-service
node scripts/build-service.mjs workforce-service
node scripts/build-service.mjs payment-service
node scripts/build-service.mjs inventory-service
node scripts/build-service.mjs engagement-service
node scripts/build-service.mjs notification-service
node scripts/build-service.mjs reporting-service
node scripts/build-service.mjs api-gateway

# Copy Prisma clients to compiled output
Copy-Item -Path "node_modules\@prisma\client-identity" -Destination ".run\identity-service\node_modules\@prisma\client-identity" -Recurse -Force
Copy-Item -Path "node_modules\@prisma\client-order" -Destination ".run\order-service\node_modules\@prisma\client-order" -Recurse -Force
Copy-Item -Path "node_modules\@prisma\client-catalog" -Destination ".run\catalog-service\node_modules\@prisma\client-catalog" -Recurse -Force
Copy-Item -Path "apps\node_modules\@prisma\client-kitchen" -Destination ".run\kitchen-service\node_modules\@prisma\client-kitchen" -Recurse -Force
Copy-Item -Path "apps\node_modules\@prisma\client-workforce" -Destination ".run\workforce-service\node_modules\@prisma\client-workforce" -Recurse -Force
Copy-Item -Path "apps\node_modules\@prisma\client-payment" -Destination ".run\payment-service\node_modules\@prisma\client-payment" -Recurse -Force
Copy-Item -Path "node_modules\@prisma\client" -Destination ".run\inventory-service\node_modules\@prisma\client" -Recurse -Force
Copy-Item -Path "apps\node_modules\@prisma\client-engagement" -Destination ".run\engagement-service\node_modules\@prisma\client-engagement" -Recurse -Force
Copy-Item -Path "apps\node_modules\@prisma\client-notification" -Destination ".run\notification-service\node_modules\@prisma\client-notification" -Recurse -Force
Copy-Item -Path "apps\node_modules\@prisma\client-reporting" -Destination ".run\reporting-service\node_modules\@prisma\client-reporting" -Recurse -Force
```

### 4. Start All Services (each in separate terminal)

**Terminal 1 - Identity Service (port 3011):**
```bash
cd backend
node .run/identity-service/apps/identity-service/src/main.js
```

**Terminal 2 - Catalog Service (port 3012):**
```bash
cd backend
node .run/catalog-service/apps/catalog-service/src/main.js
```

**Terminal 3 - Inventory Service (port 3013):**
```bash
cd backend
node .run/inventory-service/apps/inventory-service/src/main.js
```

**Terminal 4 - Order Service (port 3014):**
```bash
cd backend
node .run/order-service/apps/order-service/src/main.js
```

**Terminal 5 - Payment Service (port 3015):**
```bash
cd backend
node .run/payment-service/apps/payment-service/src/main.js
```

**Terminal 6 - Kitchen Service (port 3016):**
```bash
cd backend
node .run/kitchen-service/apps/kitchen-service/src/main.js
```

**Terminal 7 - Workforce Service (port 3017):**
```bash
cd backend
node .run/workforce-service/apps/workforce-service/src/main.js
```

**Terminal 8 - Engagement Service (port 3018):**
```bash
cd backend
node .run/engagement-service/apps/engagement-service/src/main.js
```

**Terminal 9 - Notification Service (port 3019):**
```bash
cd backend
node .run/notification-service/apps/notification-service/src/main.js
```

**Terminal 10 - Reporting Service (port 3020):**
```bash
cd backend
node .run/reporting-service/apps/reporting-service/src/main.js
```

**Terminal 11 - API Gateway (port 3000):**
```bash
cd backend
node .run/api-gateway/apps/api-gateway/src/main.js
```

### 5. Start Frontend
```bash
cd frontend
npm install
npm run dev
```
Frontend runs on `http://localhost:5173`

## Service Ports Summary

| Service | Port | Description |
|---------|------|-------------|
| API Gateway | 3000 | Main entry point, routes to services |
| Identity | 3011 | Auth, users, addresses |
| Catalog | 3012 | Menu, categories, branches, settings |
| Inventory | 3013 | Stock, ingredients, recipes |
| Order | 3014 | Orders, tables, reservations |
| Payment | 3015 | Payments, Chapa integration |
| Kitchen | 3016 | Tickets, stations |
| Workforce | 3017 | Employees, shifts, attendance |
| Engagement | 3018 | Reviews, loyalty, promotions |
| Notification | 3019 | Notifications |
| Reporting | 3020 | Analytics, dashboards |

## Development Mode (Hot Reload)

For development with hot reload, use the custom dev scripts (auto-rebuilds on file changes):

```bash
cd backend

# Start individual services with hot reload (each in separate terminal)
npm run start:dev:identity      # Identity Service (port 3011)
npm run start:dev:catalog       # Catalog Service (port 3012)
npm run start:dev:inventory     # Inventory Service (port 3013)
npm run start:dev:order         # Order Service (port 3014)
npm run start:dev:payment       # Payment Service (port 3015)
npm run start:dev:kitchen       # Kitchen Service (port 3016)
npm run start:dev:workforce     # Workforce Service (port 3017)
npm run start:dev:engagement    # Engagement Service (port 3018)
npm run start:dev:notification  # Notification Service (port 3019)
npm run start:dev:reporting     # Reporting Service (port 3020)
npm run start:dev:gateway       # API Gateway (port 3000)
```

These commands:
1. Compile the service using the custom build script
2. Copy Prisma client to the output directory
3. Start the service with nodemon watching `apps/<service>/src` and `libs/`
4. Auto-rebuild and restart on any TypeScript file changes

## Troubleshooting

### Port Already in Use
```bash
# Find and kill process on port
netstat -ano | findstr :3012
taskkill /PID <PID> /F
```

### Prisma Client Not Found
```bash
# Regenerate and copy
npx prisma generate --schema=apps/<service>/prisma/schema.prisma
Copy-Item -Path "node_modules\@prisma\client-<service>" -Destination ".run\<service>\node_modules\@prisma\client-<service>" -Recurse -Force
```

### Database Connection Failed
- Ensure Docker containers are running: `docker ps`
- Check PostgreSQL logs: `docker logs <postgres-container-id>`
- Verify DATABASE_URL in `.env` files matches `postgresql://postgres:devpostgres@localhost:5433/restaurant_ordering?schema=<service>`

### RabbitMQ Connection Failed
- Check RabbitMQ is running: `docker ps`
- Management UI: http://localhost:15672 (guest/guest)

## Test Credentials (Seeded by Identity Service)

| Role | Email | Password |
|------|-------|----------|
| Super Admin | admin@example.com | ChangeThisStrongPassword123! |
| Demo Users | admin@habesha.com (super admin), staff@habesha.com (branch manager), waiter@habesha.com, chef@habesha.com | password123 |
| Demo Users | dawit@email.com | password123 |

Roles available: super_admin, branch_manager, waiter, chef, customer

## Frontend Environment Variables

Create `frontend/.env` (all HTTP API calls and Socket.IO notifications go through the gateway on port 3000 — the frontend never calls microservice ports directly):

```
VITE_API_GATEWAY_URL=http://localhost:3000
```

See `backend/docs/gateway.md` for the gateway routing table, security model, and deployment notes.

## Known Issues to Fix

1. ~~**API Gateway** - Currently only returns "Hello World", needs proxy routing implementation per `docs/api-map.md`~~ **Done** — the gateway now reverse-proxies all 10 services with JWT verification, branch-membership checks, rate limiting, CORS, correlation logging and health probes. See `backend/docs/gateway.md`.
2. **engagementApi.ts** - `/loyalty` endpoint doesn't exist, should use `/loyalty/accounts/me` or `/loyalty/balance`
3. **Missing Routes** - WorkforcePage, KitchenPage, EngagementPage exist but not in router.tsx
4. **Order Service** - Uses different Prisma output path, ensure client-order is copied correctly

## Running Tests

```bash
cd backend
npm test
```