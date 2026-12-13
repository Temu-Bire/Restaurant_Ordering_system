# Session Handoff — Branchless 4-Role Refactor (COMPLETE 2026-12-13)

## Objective

Branchless, 4-role, 7-service refactor: API Gateway, Identity, Catalog (absorbing
Inventory/tables/reservations/reviews), Order, Kitchen, Payment, Reporting. Notification,
Engagement, Workforce services and all branch functionality removed. Frontend is
gateway-only (`VITE_API_GATEWAY_URL=http://localhost:3000`).

Roles: `ADMIN`, `WAITER`, `CHEF`, `CUSTOMER`. Demo accounts: `admin@habesha.com` ADMIN,
`waiter@habesha.com` WAITER, `chef@habesha.com` CHEF, `dawit@email.com` CUSTOMER.

## Commits (local only — do not push)

- `f931338` Step A+B: backend 4 roles, Identity drops `BranchMembership`.
- `0e33be8` Step C: Catalog absorbs ingredients/tables/reservations/reviews, atomic reserve/release, delivery-quote.
- `c8b441b` Step C2/C3: Order branchless (reserve flow, completed-items), Kitchen/Payment/Reporting branchless.
- `63f7072` Step D: deleted notification/engagement/workforce/inventory services; branchless gateway; pruned contracts. (Also deleted `frontend/public/LandingPage1.png` + `image.png` — no src references; restore from `3d6ff5b` if wanted.)
- `86de631` Step E WIP checkpoint (core types + API layer).
- `d06dd64` Step E complete: frontend overhaul — deleted branches/workforce/engagement/notifications features, socket client, `BranchContext`; single ADMIN section (`/admin/*`) with legacy redirects from `/super-admin/*`, `/hq-manager/*`, `/branch-manager/*`, `/inventory-clerk/*`, `/cashier/*`; chef inventory route; waiter reservations; Catalog-backed inventory/tables/reservations/reviews; delivery quote via Catalog settings; CartPage passes `tableId` for dine-in.
- Step F commits on top of `d06dd64`: backend reporting dashboards expanded to frontend shapes (`GET /reports/dashboard/admin|staff`, staff relaxed to ADMIN/WAITER/CHEF), frontend `getAnalytics` composed from reporting + Catalog endpoints, rewritten catalog/order seeds, rewritten docs (`backend/AGENTS.md`, `RUNBOOK.md`, `backend/docs/*.md`).

## Verification (all green at completion)

- Backend: `nest build` OK for api-gateway, identity, catalog, order, kitchen, payment, reporting; vitest 23 files / 106 tests pass.
- Frontend: `npm.cmd run build` (tsc + vite) OK; vitest 4 files / 15 tests pass.
- Grep gate: no `SUPER_ADMIN|BRANCH_MANAGER|BranchMembership|branchId` in frontend/backend src except interim `Outbox.branchId` storage column (always written `null`).

## Environment reminders

- Repo root `C:\Users\temub\Desktop\projects\Restaurant_Ordering_system`, branch `microservices`, local commits only.
- PowerShell: use `npm.cmd` / `npx.cmd`. `docker` not in agent PATH (user runs infra locally). No `rg`; use `Select-String`.
- Ports: gateway 3000, identity 3011, catalog 3012, order 3014, payment 3015, kitchen 3016, reporting 3020, frontend 5173; Postgres 5433, RabbitMQ 5672/15672, Redis 6379.
- PowerShell `Set-Content` can corrupt UTF-8 in .tsx files (vite: "stream did not contain valid UTF-8") — normalize with `[IO.File]::WriteAllText($f, $text, (UTF8 no BOM))` after scripted edits.

## Remaining manual / known items (not blockers)

1. Live alt-port smoke test against a running stack was not executed in the agent shell (no docker); run `node backend/scripts/start-all.mjs` locally and click through login → order → payment → kitchen → reports. `PORT` env override works per service.
2. Drop orphan DB schemas manually if desired: `inventory`, `engagement`, `workforce`, `notification` (see `backend/docs/schema-split.md`).
3. Run seeds against a live DB when convenient: `npm.cmd --prefix backend run seed:catalog-order` (syntax-checked only).
4. Known gaps: no payment-result consumer in Order (payment failure doesn't auto-release reserved quantities; cancel does); `POST /orders/cleanup-holds` stub; dashboard `delivery.feesCollectedToday = 0` (not separable in aggregates); `recentActivity` arrays are empty (no source event).
5. Decision pending since Step D: restore or keep deleted `frontend/public/LandingPage1.png` / `image.png`.
