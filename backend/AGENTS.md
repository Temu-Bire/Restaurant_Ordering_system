# AGENTS.md

## Production data: NestJS Observe

This app reports its traces, errors, logs and metrics to [NestJS Observe](https://observe.nestjs.com) through `ObserveModule` in `src/app.module.ts`. Its key pair comes from `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` in `.env`, which `npx @nestjs/observe link` writes.

When a task depends on how the app behaves in production - an error users hit, a slow endpoint, a failing job, whether a release made things worse - work from that data, not from the code alone:

- The Observe MCP server answers those questions directly: errors with their traces and logs, slow operations, jobs, and what a release changed (`find_regressions`, `diff_release`). It is included on the Pro plan and above. In Claude Code: `claude mcp add observe --transport http https://observe-api.nestjs.com/mcp`, and the client opens a browser to approve. Other clients: https://www.observe.nestjs.com/documentation/mcp
- Without it, the user can open the request or error in the Observe dashboard and click **Copy agent prompt**, which hands over that page's trace, stack and logs as text.

## Microservices Architecture Rules

This is a NestJS monorepo being converted from a modular monolith (apps/backend) into microservices: apps/api-gateway, identity-service, catalog-service, order-service, kitchen-service, payment-service, inventory-service, workforce-service, engagement-service, notification-service, reporting-service, and libs/contracts, libs/common, libs/messaging. It is a restaurant system: one brand, many branches.

### Core Principles

- **apps/backend is read-only reference code** - Do not modify the monolith. Use it as a reference for understanding domain logic, route paths, and response shapes.
- **Service isolation** - Each service uses only its own database. No imports from another app's database or direct Prisma client access across services.
- **Event-driven communication** - Services share data through events defined in libs/contracts. Keep local snapshots of data you need from other services.
- **HTTP calls with caution** - A direct HTTP call is allowed only when an answer is needed immediately. Always use a timeout.
- **Transactional outbox** - Publish events through a transactional outbox pattern. Consumers must be idempotent using an inbox pattern.
- **No network in transactions** - Never make network calls inside a database transaction.
- **Branch-based isolation** - Branch data has branchId. The branch comes from the x-branch-id header, and every record must be checked against it.
- **Money handling** - Use Decimal for all monetary values. Prices and totals are computed on the server.
- **API compatibility** - Keep the monolith's route paths and response shapes so the frontend keeps working.
- **Libraries purpose** - libs contain technical code and contracts only. No business logic that belongs in a service.
- **Security** - Never commit secrets. Add dependencies only when needed and explain why.
- **Definition of done** - Done means npm run build and npm test pass. If something is unclear, ask.
