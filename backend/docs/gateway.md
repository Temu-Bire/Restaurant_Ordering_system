# API Gateway & Security Architecture

The API gateway (`backend/apps/api-gateway`, port **3000**) is the single public HTTP entry point for the frontend. It contains **no restaurant business logic** — it authenticates requests, rate-limits, and reverse-proxies to the 7 business microservices, which each re-validate authentication and authorization independently. The system is branchless: there is no branch context, no `x-branch-id`, and JWTs carry no branch memberships.

```mermaid
flowchart LR
    FE[React frontend :5173] -->|HTTP + Bearer JWT| GW[API Gateway :3000<br/>proxy · JWT verify · rate limit · CORS]
    GW -->|/api/auth,/api/users,/api/addresses| ID[Identity :3011]
    GW -->|/api/menu,/api/categories,/api/settings,/api/inventory,/api/tables,/api/reviews| CAT[Catalog :3012]
    GW -->|/api/orders| ORD[Order :3014]
    GW -->|/api/payments,/api/cash-sessions| PAY[Payment :3015]
    GW -->|/api/tickets,/api/stations| KIT[Kitchen :3016]
    GW -->|/api/reports| REP[Reporting :3020]
    GW -->|/api/notifications| NOT[Notification :3019]
    GW -->|/socket.io| NOT
    GW -->|/uploads/menu/*| CAT
    GW -->|/uploads/avatars/*| ID
```

## Routing table

Existing paths are preserved (`/api/...` forwarded unchanged, because every service mounts the global `api` prefix). The first segment after `/api` selects the upstream (`backend/apps/api-gateway/src/proxy/service-routes.ts`).

| Prefix | Service | Port |
|---|---|---|
| `/auth`, `/users`, `/addresses` | identity | 3011 |
| `/menu`, `/categories`, `/settings`, `/inventory`, `/tables`, `/reviews` | catalog | 3012 |
| `/orders` | order | 3014 |
| `/payments`, `/cash-sessions` | payment | 3015 |
| `/tickets`, `/stations` | kitchen | 3016 |
| `/reports` | reporting | 3020 |
| `/notifications` | notification | 3019 |

Uploads: `/uploads/menu/*` → catalog, `/uploads/avatars/*` → identity, any other `/uploads/*` → identity. Socket.IO upgrades on `/socket.io` are forwarded to the notification service (port 3019), which serves the JWT-authenticated `/notifications` namespace.

## Authentication & header hygiene

- Frontend calls only the gateway (`VITE_API_GATEWAY_URL`, default `http://localhost:3000`); it never calls services directly.
- Gateway verifies HS256 JWTs itself (`src/proxy/jwt-verify.ts`, HMAC + `timingSafeEqual`) for protected routes and **fails closed with 503 when `JWT_SECRET` is unset**. Public routes (login/register, public menu reads, Chapa webhook only for payments, review reads, settings/delivery-quote, tables list, health) are listed in `src/proxy/public-routes.ts`; payment verification endpoints require an authenticated token.
- The gateway strips spoofable client identity headers (`x-user-id`, `x-user-role`, `x-role`, `x-global-role`, `x-authenticated-*`, `x-internal-*`, `x-service-identity`) and sets a sanitized/generated `x-correlation-id`. Services must trust only the verified JWT (`globalRole`: `ADMIN | WAITER | CHEF | CUSTOMER`), never headers.
- Identity signs HS256 tokens with payload `{ sub, email, globalRole, iat, exp }` — no `iss`/`aud`, no branch claims. Disabled users are checked at login only; already-issued tokens stay valid until `exp` (stateless).
- Service-to-service calls that need an immediate answer (for example Order → Catalog stock reserve/release, Notification → Identity contact lookup) send the shared `x-internal-token`. Each service's `JwtAuthGuard` accepts it only when it matches `INTERNAL_API_TOKEN` and attaches an internal `ADMIN` service principal. The gateway strips client-supplied `x-internal-*` headers, so this token can never be injected from a browser.

## Limits & configuration (`gateway-config.ts`)

| Env | Default | Meaning |
|---|---|---|
| `JWT_SECRET` | — (required in prod) | HS256 signing secret; protected routes 503 without it |
| `GATEWAY_TIMEOUT_MS` | 30000 | upstream timeout |
| `GATEWAY_MAX_JSON_BODY_BYTES` | 1048576 | JSON body cap |
| `GATEWAY_MAX_UPLOAD_BODY_BYTES` | 10485760 | upload body cap |
| `GATEWAY_RATE_LIMIT_WINDOW_MS` | 60000 | rate-limit window |
| `GATEWAY_RATE_LIMIT_MAX` | 300 | general requests per window |
| `GATEWAY_AUTH_RATE_LIMIT_MAX` | 20 | auth-endpoint requests per window |
| `GATEWAY_TRUST_PROXY` | off | only the exact value `true` trusts proxy headers |

Per-service ports can be overridden with the usual `*_SERVICE_URL` variables; `PORT` overrides a service's listen port (used for alt-port smoke tests).

## Health

`GET /api/health` on the gateway returns aggregate upstream health (`src/proxy/health-check.ts`). Individual services also expose health under their own `/api` prefix.
