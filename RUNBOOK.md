# Restaurant Ordering System - Runbook

## Prerequisites
- Node.js 20+
- Docker Desktop (for PostgreSQL, RabbitMQ, Redis)
- pnpm or npm

## Quick Start (All Services)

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
| Demo Users | <role>@habesha.com | password123 |
| Demo Users | dawit@email.com | password123 |

Roles available: admin, hq_manager, branch_manager, cashier, waiter, chef, inventory_clerk, customer

## Frontend Environment Variables

Create `frontend/.env`:
```
VITE_API_URL=http://localhost:3000/api
VITE_API_IDENTITY_URL=http://localhost:3011
VITE_API_CATALOG_URL=http://localhost:3012
VITE_API_INVENTORY_URL=http://localhost:3013
VITE_API_ORDER_URL=http://localhost:3014
VITE_API_PAYMENT_URL=http://localhost:3015
VITE_API_KITCHEN_URL=http://localhost:3016
VITE_API_WORKFORCE_URL=http://localhost:3017
VITE_API_ENGAGEMENT_URL=http://localhost:3018
VITE_API_NOTIFICATION_URL=http://localhost:3019
VITE_API_REPORTING_URL=http://localhost:3020
```

## Known Issues to Fix

1. **API Gateway** - Currently only returns "Hello World", needs proxy routing implementation per `docs/api-map.md`
2. **engagementApi.ts** - `/loyalty` endpoint doesn't exist, should use `/loyalty/accounts/me` or `/loyalty/balance`
3. **Missing Routes** - WorkforcePage, KitchenPage, EngagementPage exist but not in router.tsx
4. **Order Service** - Uses different Prisma output path, ensure client-order is copied correctly

## Running Tests

```bash
cd backend
npm test
```