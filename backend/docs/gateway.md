# API Gateway & Security Architecture

The API gateway (`backend/apps/api-gateway`, port **3000**) is the single public HTTP entry point for the frontend. It contains **no restaurant business logic** — it authenticates requests, checks branch context, rate-limits, and reverse-proxies to the 10 business microservices, which each re-validate authentication and authorization independently.

```mermaid
flowchart LR
    FE[React frontend :5173] -->|HTTP + Bearer JWT| GW[API Gateway :3000<br/>proxy · JWT verify · branch check · rate limit · CORS]
    GW -->|/api/auth,/api/users,/api/addresses| ID[Identity :3011]
    GW -->|/api/menu,/api/categories,/api/branches,/api/settings| CAT[Catalog :3012]
    GW -->|/api/inventory,/api/suppliers,/api/purchase-orders,/api/transfers| INV[Inventory :3013]
    GW -->|/api/orders,/api/tables,/api/reservations,/api/delivery| ORD[Order :3014]
    GW -->|/api/payments,/api/cash-sessions| PAY[Payment :3015]
    GW -->|/api/tickets,/api/stations| KIT[Kitchen :3016]
    GW -->|/api/employees,/api/shifts,/api/attendance| WF[Workforce :3017]
    GW -->|/api/reviews,/api/loyalty,/api/promotions| ENG[Engagement :3018]
    GW -->|/api/notifications| NOT[Notification :3019]
    GW -->|/api/reports| REP[Reporting :3020]
    FE -->|Socket.IO /socket.io/*| GW
    GW -->|/uploads/menu/*| CAT
    GW -->|/uploads/avatars/*| ID
```

## Phase 1 findings (architecture before this work)

- **Gateway**: only `GET /api` → `"Hello World!"`; frontend called each service directly via `VITE_API_*_URL`.
- **JWT**: identity service signs HS256 tokens (`JWT_SECRET`, default 7d expiry) with payload `{ sub, email, globalRole, branchMemberships: [{ branchId, role, isDefault }], iat, exp }`. Tokens carry **no `iss`/`aud`**. Disabled users are checked at login only; already-issued tokens stay valid until `exp` (stateless).
- **Authorization in services**: identity, order and inventory verified JWTs themselves. **Catalog, payment, kitchen, workforce, engagement, notification and reporting had no auth guard at all** — they trusted any caller. Several services also trusted query-string identities (engagement reviews took `userId`/`moderatorId`/`userRole` from the query string).
- **Branch context**: frontend sends `x-branch-id`; services that check memberships read them from the JWT (`branchMemberships`) via `BranchRoleGuard` — but an unchecked pass-through header meant any direct caller could set any branch on unguarded services.
- **Services**: all serve under global prefix `/api` on ports 3011–3020; shared DB `restaurant_ordering` with per-service schemas; RabbitMQ outbox/inbox between services (unchanged by this work).

## Routing table

Existing paths are preserved (`/api/...` forwarded unchanged). The first segment after `/api` selects the upstream.

| Prefix | Service | Port |
|---|---|---|
| `/auth`, `/users`, `/addresses` | identity | 3011 |
| `/menu`, `/categories`, `/branches`, `/settings` | catalog | 3012 |
| `/inventory`, `/suppliers`, `/purchase-orders`, `/transfers` | inventory | 3013 |
| `/orders`, `/tables`, `/reservations`, `/delivery` | order | 3014 |
| `/payments`, `/cash-sessions` | payment | 3015 |
| `/tickets`, `/stations` | kitchen | 3016 |
| `/employees`, `/shifts`, `/attendance` | workforce | 3017 |
| `/reviews`, `/loyalty`, `/promotions` | engagement | 3018 |
| `/notifications` + `/socket.io/*` | notification | 3019 |
| `/reports` | reporting | 3020 |
| `/uploads/menu/*` | catalog (static images) | 3012 |
| `/uploads/avatars/*`, other `/uploads/*` | identity (static avatars) | 3011 |

Gateway-owned endpoints: `GET /health` and `GET /api/health` (probes every upstream `GET /api` with a short timeout; returns per-service `up`/`down` by name only — no URLs leaked), `GET /api` (legacy hello).

## Authentication flow

1. Client sends `Authorization: Bearer <JWT>` (identity-issued, HS256).
2. Gateway verifies signature (constant-time), `exp` (required), `nbf` if present, and `iss`/`aud` **only if** `JWT_ISSUER`/`JWT_AUDIENCE` are configured.
3. Missing/invalid/expired token on a protected route → `401` with a generic body `{ statusCode, message, correlationId }`.
4. Public routes (below) never require a token; an invalid token on a public route is ignored at the gateway and the upstream's own `@Public()` handling decides.
5. The `Authorization` header is forwarded as-is — **every service re-verifies the JWT itself** (`JwtAuthGuard`). The gateway is never a trust bypass.
6. Client-supplied identity headers (`x-user-id`, `x-role`, `x-global-role`, `x-authenticated-*`, `x-internal-*`, `x-service-identity`, …) are **stripped** before forwarding. Identity comes only from the verified token.

Public routes at the gateway (mirroring `@Public()` in services): `POST /auth/register|login|forgot-password|reset-password`; `GET /menu`, `GET /menu/:id`, `GET /categories`, `GET /branches`, `GET /branches/:id`, `GET /settings`, `GET /settings/branch/:id`; `GET /tables`; `GET /delivery/config|tiers`, `POST /delivery/quote`; `GET /reviews/food/:id`, `GET /reviews/summary/:id`; `GET /promotions`, `GET /promotions/valid`; `POST /payments/webhook/chapa`, `POST /payments/:id/verify`, `GET /payments/verify/:txRef`; plus gateway health/hello and `/uploads/*`.

## Authorization & branch security flow

For authenticated, non-public requests the gateway additionally evaluates the requested `x-branch-id` against the **verified token's** `branchMemberships`:

- `SUPER_ADMIN` / `HQ_MANAGER` global role → any branch allowed (services still enforce their own role rules).
- User with staff memberships → requested branch must be one of their memberships, else `403`.
- Pure `CUSTOMER` (no staff membership) → branch header is treated as browsing context; resource ownership (own orders/addresses/reviews) remains enforced by the owning service from the token `sub`.
- Staff global role with **no** memberships embedded in the token → allowed through; the service's own `BranchRoleGuard`/`RolesGuard` is the enforcement point (fallback avoids breaking staff tokens issued before memberships existed).
- No `x-branch-id` → allowed through; services that require a branch return their own `400`.

The gateway never trusts frontend role routing and never invents identity headers for upstreams. Service-level `RolesGuard`/`BranchRoleGuard` rules are unchanged and remain authoritative.

### Service-level hardening (Phase 6)

Catalog, payment, kitchen, workforce, engagement, notification and reporting now register the shared `JwtAuthGuard` globally (`APP_GUARD`), so direct-to-service calls without a valid token get `401` just like identity/order/inventory always did. Genuinely public endpoints were marked `@Public()` where missing (payment verify-by-tx-ref/verify, engagement food reviews/summary, promotion list/valid). The engagement reviews controller now derives `userId`/`moderatorId` from the verified token (`@CurrentUser()`) instead of trusting query parameters, and moderation requires `SUPER_ADMIN`/`HQ_MANAGER`/`BRANCH_MANAGER` via `RolesGuard`.

## Service-to-service security

- **No new trust in the gateway**: services ignore identity headers and verify the bearer JWT themselves; the gateway strips client-supplied identity headers so they cannot be spoofed through it.
- Existing internal HTTP callers are unaffected: order→catalog reads public menu/settings; order→identity address lookup already behaved as before (see Limitations).
- RabbitMQ authentication/authorization configuration is unchanged.
- **Production guidance**: do not expose service ports (3011–3020) publicly — only the gateway (3000) should be reachable from clients. Network-segment services in a private VPC/subnet and load-balance only the gateway.

## Gateway protections

- **Rate limiting** (in-memory fixed window, per client IP): global `GATEWAY_RATE_LIMIT_MAX` (default 300/min) and stricter `GATEWAY_AUTH_RATE_LIMIT_MAX` (default 20/min) for login/register/forgot/reset. `429` + `Retry-After`.
- **Body limits**: JSON `GATEWAY_MAX_JSON_BODY_BYTES` (default 1 MiB), multipart `GATEWAY_MAX_UPLOAD_BODY_BYTES` (default 10 MiB) — enforced on `Content-Length` and on streamed bytes.
- **Timeouts**: upstream inactivity timeout `GATEWAY_TIMEOUT_MS` (default 30 s) → `504`. Unavailable upstream → sanitized `502` (no host/port/URL in the body).
- **CORS**: explicit allowlist via `CORS_ORIGINS` (comma-separated) or `FRONTEND_URL`; unknown origins get no `Access-Control-Allow-Origin`.
- **Security headers**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store` on authenticated responses; upstream `Server`/`X-Powered-By` stripped.
- **Correlation & logging**: inbound `x-correlation-id` (validated) or a generated UUID is propagated upstream and echoed in responses; one structured JSON log line per proxied request (correlation id, method, service, route segment, status, duration, token subject). Tokens, passwords, bodies and query strings are never logged.
- **Raw streaming proxy**: bodies (JSON, multipart uploads, downloads) are piped unmodified; query strings, methods (GET/POST/PUT/PATCH/DELETE/…) and response status/headers are preserved.

## Environment variables

Gateway (`backend/apps/api-gateway/.env`, template in `.env.example`):

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | Gateway port used by the shared bootstrap (`listenHttpApp(app, 3000)`) |
| `JWT_SECRET` | — (required for protected routes) | Same secret the identity service signs with |
| `JWT_ISSUER` / `JWT_AUDIENCE` | unset | Enforced by gateway only when set (current tokens have neither) |
| `IDENTITY_SERVICE_URL` … `REPORTING_SERVICE_URL` | `http://localhost:3011` … `:3020` | Upstream base URLs |
| `CORS_ORIGINS` / `FRONTEND_URL` | `FRONTEND_URL` or localhost defaults | Allowed browser origins |
| `GATEWAY_TIMEOUT_MS` | `30000` | Upstream inactivity timeout |
| `GATEWAY_MAX_JSON_BODY_BYTES` | `1048576` | JSON body cap |
| `GATEWAY_MAX_UPLOAD_BODY_BYTES` | `10485760` | Multipart body cap |
| `GATEWAY_RATE_LIMIT_WINDOW_MS` | `60000` | Rate-limit window |
| `GATEWAY_RATE_LIMIT_MAX` | `300` | Requests/window/IP (global) |
| `GATEWAY_AUTH_RATE_LIMIT_MAX` | `20` | Requests/window/IP (auth endpoints) |
| `GATEWAY_TRUST_PROXY` | `false` | Trust `X-Forwarded-For` (only behind a trusted proxy) |

Frontend (`frontend/.env`): set only `VITE_API_GATEWAY_URL=http://localhost:3000`. The frontend never calls microservice ports directly — HTTP APIs, image uploads/reads, and the Socket.IO notification connection all go through the gateway.

## Local development

From the repo root, the existing one-command launcher already starts the gateway with everything (it builds `api-gateway` and all services):

```bash
node backend/scripts/start-all.mjs
# from backend/: node scripts/start-all.mjs
```

Or run just the gateway against already-running services:

```bash
cd backend
node scripts/build-service.mjs api-gateway
node .run/api-gateway/apps/api-gateway/src/main.js
curl http://localhost:3000/health
```

Frontend: set `VITE_API_GATEWAY_URL` (see above) and restart `npm run dev`. All API clients, branch selection (`x-branch-id`), multipart uploads, Chapa initiation/return flows and token handling work unchanged; only the base URL resolution changes.

## Socket.IO strategy

Notification Socket.IO traffic goes **through the gateway**: HTTP polling requests to `/socket.io/*` are proxied to the notification service (no gateway bearer check — the notification gateway verifies the handshake JWT itself), and WebSocket upgrades to `/socket.io/*` are forwarded as raw TCP/TLS pipes to the notification service with spoofed identity headers stripped. The frontend socket client (`frontend/src/lib/notificationSocket.ts`) therefore connects to the gateway origin (`${VITE_API_GATEWAY_URL}/notifications` namespace). The kitchen service's WebSocket gateway is not yet used by the frontend; when it is, apply the same `/socket.io/` upgrade pattern or a dedicated path prefix.

## Testing

```bash
cd backend
npm exec vitest run apps/api-gateway/src/proxy   # gateway unit + integration tests (33 tests)
npm test                                          # full backend suite
```

Gateway tests cover: all-route proxying against a stub upstream, public vs protected routes, valid/expired/wrong-secret/`alg=none`/malformed/is/aud tokens, branch membership allow/deny, fake identity-header stripping, JSON + multipart body forwarding, query preservation, correlation ids, 404 unknown paths, sanitized 502, 504 timeout, 413 limits, auth rate limiting, and security headers. Integration was also smoke-tested live: login through the gateway as a seeded cashier, own-branch `200`, other-branch `403`, no/bad token `401`, public menu `200`, and direct-to-service unauthenticated calls now `401` on the seven hardened services.

## Deployment notes

- Build with the existing pipeline (`node scripts/build-service.mjs api-gateway`, or `npm run build`); run `node .run/api-gateway/apps/api-gateway/src/main.js` with the gateway working directory so `apps/api-gateway/.env` resolves — in containers, prefer real environment variables over `.env` files.
- Set a strong unique `JWT_SECRET` shared **only** between identity and gateway/services (same value everywhere tokens are verified), `CORS_ORIGINS` to your real frontend origins, and upstream URLs to internal service addresses.
- Expose only port 3000 publicly (HTTP APIs and `/socket.io/` both terminate there); keep 3011–3020 private.
- Health checks: `GET /health` on the gateway (liveness + per-service dependency status).

## Known limitations / remaining risks

1. **Stateless token revocation**: disabling a user blocks new logins, but already-issued tokens remain valid until expiry (7 d default). Mitigation: shorten `JWT_EXPIRES_IN`, or add a token-version/denylist check in identity-issued validation (future work).
2. **No `iss`/`aud`** in current tokens; gateway enforces them only if configured. Adding them at issuance + the shared guard is a coordinated follow-up.
3. **Direct service ports** are still reachable in local dev by design; production safety depends on network segmentation (see above). Any client that can reach a service port directly still faces that service's JWT guard, but defense-in-depth wants the network closed.
4. **Order→identity address lookup** sends no credentials and already failed authorization before this work; fixing it needs a service-to-service credential design (internal token or address snapshots via events) — out of scope here, unchanged.
5. **Promotions list** is public per the existing API map; its service query should restrict unauthenticated listings to active promotions (service-level follow-up). It currently also returns `500` in the seeded dev DB because the engagement schema's promotion table migration has not been applied there.
6. **Socket.IO upgrade proxying** is a raw pipe to the notification service (no HTTP-level inspection of frames); handshake authentication remains the notification gateway's responsibility. The kitchen WebSocket gateway is not proxied yet (unused by the frontend).
7. **In-memory rate limiting** is per gateway instance; use a shared store (e.g. Redis) if scaling the gateway horizontally.
8. Some services' internal role checks remain coarse (e.g. branch-scoped managers are authorized by membership role regardless of which branch a resource belongs to inside that service) — unchanged business authorization, flagged for a deeper per-service audit.
