# AGENTS.md

## Microservices Architecture Rules

This is a NestJS microservices monorepo: apps/api-gateway, identity-service, catalog-service, order-service, kitchen-service, payment-service, inventory-service, workforce-service, engagement-service, notification-service, reporting-service, plus libs/contracts, libs/common, libs/messaging. It is a restaurant system: one brand, many branches. The original monolith was removed; git history is the only reference for legacy behavior.

### Core Principles

- **No monolith** - The monolith and its schema were removed. If legacy behavior or response shapes are needed, consult git history, not the working tree.
- **Service isolation** - All services share one PostgreSQL database (`restaurant_ordering`), each owning its own PostgreSQL schema via the `?schema=<service>` connection parameter. Never read another service's schema or import its Prisma client.
- **Event-driven communication** - Services share data through events defined in libs/contracts. Keep local snapshots of data you need from other services.
- **HTTP calls with caution** - A direct HTTP call is allowed only when an answer is needed immediately. Always use a timeout.
- **Transactional outbox** - Publish events through a transactional outbox pattern. Consumers must be idempotent using an inbox pattern.
- **No network in transactions** - Never make network calls inside a database transaction.
- **Branch-based isolation** - Branch data has branchId. The branch comes from the x-branch-id header, and every record must be checked against it.
- **Money handling** - Use Decimal for all monetary values. Prices and totals are computed on the server.
- **API compatibility** - Keep the documented route paths and response shapes (docs/api-map.md) so the frontend keeps working.
- **Libraries purpose** - libs contain technical code and contracts only. No business logic that belongs in a service.
- **Security** - Never commit secrets. Add dependencies only when needed and explain why.
- **Definition of done** - Done means npm run build and npm test pass. If something is unclear, ask.
