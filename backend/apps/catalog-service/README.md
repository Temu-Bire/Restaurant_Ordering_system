# Catalog Service

Microservice responsible for catalog management in the Restaurant Ordering System.
Handles branches, categories, menu items, branch-specific menu configuration, and restaurant settings.

## Architecture

- **Database**: Own PostgreSQL database (service isolation - no cross-service relations)
- **ORM**: Prisma (independent schema and migrations)
- **Events**: RabbitMQ with transactional outbox/inbox patterns
- **Auth**: JWT verification inside the service (never trust gateway-supplied headers)
- **Image Storage**: Pluggable abstraction (local disk or Cloudinary)

## Prisma Schema & Migrations

Schema: `prisma/schema.prisma`
Migrations: `prisma/migrations/`

Generate Prisma client:
```bash
npx prisma generate --schema=apps/catalog-service/prisma/schema.prisma
```

Create and run migrations:
```bash
npx prisma migrate dev --schema=apps/catalog-service/prisma/schema.prisma
npx prisma migrate deploy --schema=apps/catalog-service/prisma/schema.prisma
```

## Environment Variables

See `.env.example` for required variables. Key variables:

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Secret for JWT verification (min 32 chars) |
| `PORT` | Service port (default: 3002) |
| `RABBITMQ_URL` | RabbitMQ connection URL |
| `IMAGE_STORAGE` | `local` or `cloudinary` |
| `CLOUDINARY_*` | Cloudinary credentials (when using cloudinary) |

## Endpoints

### Branches

| Method | Path | Auth | Roles | Description |
|--------|------|------|-------|-------------|
| `GET` | `/branches` | Public | - | List branches with pagination |
| `GET` | `/branches/:id` | Public | - | Get branch details |
| `POST` | `/branches` | Bearer | SUPER_ADMIN, HQ_MANAGER | Create branch |
| `PATCH` | `/branches/:id` | Bearer | Branch access | Update branch |
| `PATCH` | `/branches/:id/activate` | Bearer | Branch access | Activate branch |
| `PATCH` | `/branches/:id/deactivate` | Bearer | Branch access | Deactivate branch |

### Categories

| Method | Path | Auth | Roles | Description |
|--------|------|------|-------|-------------|
| `GET` | `/categories` | Public | - | List categories (ordered) |
| `POST` | `/categories` | Bearer | SUPER_ADMIN, HQ_MANAGER | Create category |
| `PATCH` | `/categories/:id` | Bearer | SUPER_ADMIN, HQ_MANAGER | Update category |
| `DELETE` | `/categories/:id` | Bearer | SUPER_ADMIN, HQ_MANAGER | Delete category (if empty) |

### Menu Items

| Method | Path | Auth | Roles | Description |
|--------|------|------|-------|-------------|
| `GET` | `/menu` | Public | - | List menu items (paginated, filterable, searchable) |
| `GET` | `/menu/:id` | Public | - | Get menu item details |
| `POST` | `/menu` | Bearer | SUPER_ADMIN, HQ_MANAGER | Create menu item |
| `PATCH` | `/menu/:id` | Bearer | SUPER_ADMIN, HQ_MANAGER | Update menu item |
| `DELETE` | `/menu/:id` | Bearer | SUPER_ADMIN, HQ_MANAGER | Delete menu item |
| `PATCH` | `/menu/:id/manual-availability` | Bearer | Branch access | Toggle manual availability |
| `PATCH` | `/menu/:id/branch-override` | Bearer | Branch access | Set branch-specific price/availability |
| `POST` | `/menu/:id/image` | Bearer | SUPER_ADMIN, HQ_MANAGER | Upload menu item image |

**Query parameters for `GET /menu`**: `page`, `limit`, `categoryId`, `branchId`, `isAvailable`, `search`

### Settings

| Method | Path | Auth | Roles | Description |
|--------|------|------|-------|-------------|
| `GET` | `/settings` | Public | - | Get global restaurant settings |
| `PATCH` | `/settings` | Bearer | SUPER_ADMIN, HQ_MANAGER | Update global settings |
| `GET` | `/settings/branch/:branchId` | Public | - | Get branch-specific settings |
| `PATCH` | `/settings/branch/:branchId` | Bearer | Branch access | Update branch settings |

### Query Parameters

- `branchId` on menu endpoints scopes results to a specific branch (branch-specific price/availability)
- `isAvailable` filters by effective availability (manual AND NOT stock-out)

## Roles

| Role | Capabilities |
|------|-------------|
| `SUPER_ADMIN` | Full access to all branches and settings |
| `HQ_MANAGER` | Manage multiple branches |
| `BRANCH_MANAGER` | Manage a single branch (must be member) |
| `CASHIER`, `WAITER`, `CHEF`, `CUSTOMER` | Read-only public catalog access |

Branch-based access: `BRANCH_MANAGER` can only manage branches they are a member of (verified via JWT `branchMemberships`).

## Events

### Published

| Event | Trigger | Description |
|-------|---------|-------------|
| `branch.created` | Branch created | New branch added |
| `branch.updated` | Branch updated/deactivated | Branch info or active status changed |
| `menu.item.created` | Menu item created | New menu item added |
| `menu.item.updated` | Menu item updated | Menu item or branch override changed |
| `menu.item.deleted` | Menu item deleted | Menu item removed |
| `menu.item.availability-changed` | Manual availability toggled | Item availability changed |
| `settings.changed` | Settings updated | Global or branch settings changed |

### Consumed

| Event | Source | Handler |
|-------|--------|---------|
| `stock.item-out` | Inventory Service | Set `isStockOut=true` for branch food override |
| `stock.item-restored` | Inventory Service | Set `isStockOut=false` for branch food override |

**Stock-out vs Manual Availability**: A menu item can be manually unavailable even when stock exists. Stock events only toggle `isStockOut`; they never overwrite `isManuallyAvailable`. Effective availability = `isManuallyAvailable && !isStockOut`.

## Event Reliability

- **Transactional Outbox**: Events are saved in the same DB transaction as business data
- **Idempotent Consumption**: Inbox table prevents duplicate event processing
- **Dead Letter Queue**: Failed messages go to DLQ after 3 retries

## Image Storage

Two implementations available:

1. **Local** (`IMAGE_STORAGE=local`): Stores files on disk under `uploads/menu/`, served via `APP_URL`
2. **Cloudinary** (`IMAGE_STORAGE=cloudinary`): Uploads to Cloudinary using configured credentials

Switch via `IMAGE_STORAGE` env var. No code changes required.

## Testing

```bash
# Unit tests
npx vitest run --config vitest.config.ts

# All tests (including catalog-service)
npm test
```

Test coverage includes:
- Branch access restrictions (role-based, branch-based)
- Category and menu CRUD operations
- Branch-specific prices and overrides
- Manual unavailability vs stock-out separation
- Stock-out and restoration event handling
- Duplicate event handling (idempotency)
- Invalid DTO validation
- Unauthorized access
- Event publishing failures

## Running the Service

```bash
# Install dependencies
npm install

# Generate Prisma client
npx prisma generate --schema=apps/catalog-service/prisma/schema.prisma

# Run migrations
npx prisma migrate deploy --schema=apps/catalog-service/prisma/schema.prisma

# Start the service
npm run start -- --project catalog-service
# or directly from apps/catalog-service
npx tsx src/main.ts
```

## Unresolved Issues

1. **RabbitMQ connection**: The messaging module attempts to connect to RabbitMQ on startup. If RabbitMQ is unavailable, the service starts but event publishing/consumption will fail gracefully (logged errors).
2. **Cloudinary dependency**: The `cloudinary` npm package is not in package.json. When `IMAGE_STORAGE=cloudinary`, the package must be installed separately.
3. **Event publishing reliability**: Outbox publisher polling is not yet wired into a cron/interval - events are saved to outbox but a separate process needs to call `publishPendingOutbox`.
4. **API Gateway routing**: Not implemented (per scope - gateway changes are out of scope for this service).