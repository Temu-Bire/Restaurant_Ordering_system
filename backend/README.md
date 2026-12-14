# Backend (NestJS microservices)

This workspace contains the API gateway and seven business services. See the repository
[README](../README.md) and [RUNBOOK](../RUNBOOK.md) for setup and operations, and
[docs/](docs/) for architecture details.

```powershell
npm.cmd run start:all        # build + run every service and the frontend
npm.cmd test                 # vitest
npm.cmd run lint             # oxlint
```

Service layout:

| App | Port |
|---|---|
| `apps/api-gateway` | 3000 |
| `apps/identity-service` | 3011 |
| `apps/catalog-service` | 3012 |
| `apps/order-service` | 3014 |
| `apps/payment-service` | 3015 |
| `apps/kitchen-service` | 3016 |
| `apps/notification-service` | 3019 |
| `apps/reporting-service` | 3020 |

Shared libraries: `libs/contracts` (event and DTO contracts), `libs/common` (auth,
filters, interceptors, health), `libs/messaging` (RabbitMQ, outbox, inbox).
