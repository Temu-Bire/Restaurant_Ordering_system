# Session Handoff — Branchless 4-Role Refactor (save point 2026-12-12 evening)

## Objective

Execute the branchless, 4-role, 7-service refactor: API Gateway, Identity, Catalog
(absorbing Inventory/tables/reservations/reviews), Order, Kitchen, Payment, Reporting.
Remove Notification, Engagement, Workforce services and all branch functionality.
Frontend is gateway-only (`VITE_API_GATEWAY_URL=http://localhost:3000`).

Target roles (exactly four):

- `ADMIN` — users/roles, menu/categories/prices/stock, tables/reservations, reports, review moderation.
- `CUSTOMER` — register/login, browse menu, orders/payment/history, addresses, reservations, reviews.
- `CHEF` — kitchen tickets, preparation status, manual ingredient stock updates, low-stock warnings.
- `WAITER` — walk-in/dine-in/takeaway orders without customer account, tables, assist payments, track status.

Demo accounts: `admin@habesha.com` ADMIN, `waiter@habesha.com` WAITER,
`chef@habesha.com` CHEF, `dawit@email.com` CUSTOMER.

## Repo / environment

- Root: `C:\Users\temub\Desktop\projects\Restaurant_Ordering_system`, branch `microservices`.
- Commits are LOCAL only — do not push.
- PowerShell blocks `npm.ps1`; use `npm.cmd`. `docker` not in agent PATH (user runs infra locally). `rg` unavailable in PowerShell — use `Select-String`.
- Ports: gateway 3000, identity 3011, catalog 3012, order 3014, payment 3015, kitchen 3016, reporting 3020, frontend 5173; Postgres 5433, RabbitMQ 5672/15672, Redis 6379.
- Services use global prefix `api` (`startHttpService` in `backend/libs/common/src/bootstrap/http-app.ts`); gateway forwards full `/api/...` paths upstream.

## Commits done

- `3d6ff5b` baseline 8→5 roles (superseded).
- `f931338` Step A+B: backend 4 roles, Identity drops `BranchMembership`, migration `20261212130000_branchless_roles`.
- `0e33be8` Step C: Catalog absorbs ingredients(`/inventory`)/tables/reservations/reviews, atomic `POST /menu/:id/reserve|release`, `GET /settings/delivery-quote`. `Food.availableQuantity Int?` (`null`=unlimited).
- `c8b441b` Step C2/C3: Order branchless (Catalog reserve flow, `GET /orders/mine/completed-items`, release on cancel), Kitchen/Payment branchless, Reporting derives low-stock from Catalog HTTP, ADMIN-only reports.
- `63f7072` Step D: deleted `notification/engagement/workforce/inventory` services (12,671 deletions); branchless gateway (`backend/apps/api-gateway/src/proxy/service-routes.ts` keys `identity|catalog|order|payment|kitchen|reporting`); pruned contracts (no `BranchMembership`, no event `branchId`); backend tests 23 files / 106 tests green; all `nest build` exit 0.

NOTE on `63f7072`: it also deleted `frontend/public/LandingPage1.png` and `frontend/public/image.png` (no src references). Decision still pending: restore via `git checkout 3d6ff5b -- frontend/public/LandingPage1.png frontend/public/image.png` or keep deleted. `frontend/public/` currently has `LandingPage2.png`, `LandingPage3.png`.

## Step E (frontend) — IN PROGRESS, checkpoint committed as WIP

### DONE (uncommitted at time of writing → committed in checkpoint)

Core files rewritten branchless/4-role:

- `frontend/src/shared/types/user.ts` — exactly `ADMIN/WAITER/CHEF/CUSTOMER`; role hierarchy 4/3/2/1; `isAdminRole` = ADMIN; removed `isBranchManagerOrAbove`, `branchId`, `branchMemberships` from `User`.
- `frontend/src/lib/session.ts` — removed `getUserBranchId()`.
- `frontend/src/lib/apiClient.ts` — removed `branchId` axios config + `x-branch-id` header; removed `inventory/workforce/engagement/notification` service instances (only `identity|catalog|order|payment|kitchen|reporting`, all gateway URL).
- `frontend/src/app/providers/AppProviders.tsx` — removed `BranchProvider`.
- `frontend/src/app/paths.ts` — new `admin` section (`/admin/dashboard|orders|menu|tables|reservations|inventory|alerts|users|staff|reviews|reports|settings|profile`); waiter gains `reservations`; chef gains `inventory`; removed `branchManager`/`superAdmin`/`notifications`; `HOME_BY_ROLE` 4 roles.
- `frontend/src/features/auth/api/authApi.ts` — dropped branch fields from `ApiUser`/`toUser`.
- `frontend/src/features/auth/context/AuthContext.tsx` — removed `isBranchManagerOrAbove`.

API layer rewritten against new backend (Catalog/Order shapes verified from controllers):

- `features/menu/api/menuApi.ts` — no `branchId` params; `updateFoodAvailability(id, isManuallyAvailable)` (no branch); deleted `setBranchFoodOverride`; `createFood/updateFood` accept `availableQuantity?: number|null`, `isAvailable?`; `ApiFood.availableQuantity` added; `mapApiFoodToFoodItem` passes it through (`features/menu/types/index.ts` FoodItem gained `availableQuantity?: number|null`).
- `features/orders/api/ordersApi.ts` — branchless; `CreateOrderInput` gained `tableId`, `reservationId`, `customerId`, `customerName`, `customerPhone`, `deliveryAddressText`, `latitude`, `longitude`; removed `branchId` from list/create/status/handover/assignTable/cleanupExpiredHolds signatures (callers passing 3rd-arg branchId must be fixed — compiler will list them).
- `features/tables/api/tablesApi.ts` — now `api.catalog` `/tables`; simplified signatures (no branchId).
- `features/orders/api/reservationsApi.ts` — now `api.catalog` `/reservations`; maps backend `{reservationAt ISO, durationMinutes, status lowercase, notes, tableName}` ↔ frontend `{reservationDate, reservationTime, specialRequests}`; `CreateReservationInput.tableId` now REQUIRED, uses `reservationAt` ISO (not date+time), optional `durationMinutes`.
- `features/inventory/api/inventoryApi.ts` + `types/index.ts` — now `api.catalog` `/inventory`; types aligned to backend `{name, description, stock, minimum, unit, unitCost, isActive, status, stockStatus}`; REMOVED `category/sku/expiryDate/storageLocation` and `listRecipes/saveRecipe` (InventoryPage must stop using recipes — see below); movement `type` values now `PURCHASE|WASTE|COUNT|ADJUSTMENT` (+legacy labels kept).
- `features/reviews/api/reviewsApi.ts` + `types/index.ts` — now `api.catalog` `/reviews` with ADAPTER mapping backend `{userName, status APPROVED|HIDDEN|REJECTED, comment?, moderatedByName}` → frontend `{user:{fullName}, isHidden, ...}`; `getFoodReviews` = array + `/reviews/summary/:foodId` composed into `{reviews,pagination,stats}`; `getAdminReviews` → `GET /reviews` (status `visible→APPROVED`, `hidden→HIDDEN`), stats via extra count calls + limit=100 average, food names enriched via menu list, client-side `search` filter; `createReview` accepts optional `foodId/orderId` and RESOLVES them from `/reviews/eligible-items` when only `orderItemId` given (so ReviewModal unchanged); `deleteReview` returns void (backend 204); `getStaffReviewSummary` REIMPLEMENTED client-side from public menu list + per-food summary/food-reviews (backend has no global summary; `GET /reviews` is ADMIN-only).
- `features/delivery/api/deliveryApi.ts` + `types/index.ts` — REMOVED config/tiers CRUD (endpoints deleted backend-side); only `getDeliveryQuote({latitude, longitude, subtotal})` remains: fetches Catalog `GET /settings` for restaurant coords, computes haversine in frontend, calls `GET /settings/delivery-quote?distanceKm=&amount=`, maps to frontend `DeliveryQuote {eligible, distanceKm, fee, minOrderMet, minOrderAmount, maxDistanceKm, message}`.
- `features/settings/api/settingsApi.ts` — removed `BranchSettings`/`getBranchSettings`/`updateBranchSettings`; `Settings` gained `maxDeliveryDistanceKm/minDeliveryOrderAmount/restaurantLat/restaurantLng/deliveryEnabled/dineInEnabled/takeawayEnabled` (all optional).
- `features/reports/api/reportsApi.ts` — removed branch scoping (but see route mismatch below).

### NOT DONE YET in Step E (frontend does not compile until these are finished)

1. **Delete features**: `frontend/src/features/branches/` (context/hook/api/types/pages/components), `features/workforce/`, `features/engagement/`, `features/notifications/` (incl. `NotificationCenter`), `frontend/src/lib/notificationSocket.ts`. Also delete `features/settings/pages/BranchSettingsPage.tsx`, `features/menu/components/BranchOverrideModal.tsx`, `features/delivery/components/DeliveryManagementCard.tsx`, `features/reports/pages/BranchManagerStaffPage.tsx`, `features/reports/pages/BranchManagerShiftsPage.tsx` (workforce).
2. **Layout**: remove `NotificationCenter` imports/usages in `shared/components/layout/DashboardLayout.tsx` (lines 14, 58, 77) and `Topbar.tsx` (lines 4, 32).
3. **Router rewrite** (`frontend/src/app/router.tsx`): single ADMIN section using `PATHS.admin` + `adminNav` (Dashboard, Orders, Menu, Tables, Reservations, Inventory, Alerts, Users, Reviews, Reports, Settings, Profile); remove notifications route/nav items; remove shift/staff-by-branch pages; add admin reviews route → `features/reviews/pages/AdminReviewsPage`; add chef inventory route → InventoryPage with `role="staff"`; waiter reservations route → `features/orders/pages/ReservationsPage` (check that page's API usage first); legacy redirects: `/super-admin/*`, `/hq-manager/*`, `/branch-manager/*`, `/inventory-clerk/*`, `/cashier/*` → `/admin/*` or `/waiter/*` equivalents (keep existing cashier/hq/inventory-clerk redirect blocks, retargeted).
4. **Rename wrapper pages** (mostly 3-line wrappers — rename files + default exports, or just delete wrappers and import real pages in router):
   - `reports/pages/BranchManagerDashboardPage.tsx` → Admin (merge with `SuperAdminDashboardPage.tsx` — both call `getAdminDashboard(period)`; keep ONE, delete other; BranchManager one also has tables/recentOrders sections — prefer it, drop `superAdmin` specific copy like "All Tenants").
   - `reports/pages/SuperAdminReportsPage.tsx` + `BranchManagerReportsPage.tsx` → both render `ReportsPage`; keep one `AdminReportsPage` or import `ReportsPage` directly.
   - `reports/pages/SuperAdminSettingsPage.tsx` → renders `settings/pages/SettingsPage`; import directly.
   - `menu/pages/SuperAdminMenuPage.tsx` → renders `MenuManagementPage` (title "Global Menu Management…" mentions per-branch overrides — update copy); `BranchManagerMenuPage.tsx` is the big one (32 branch refs, uses `useBranch`, `BranchOverrideModal`) — see page surgery below. Likely: Admin menu = `MenuManagementPage` cleaned; delete `BranchManagerMenuPage` if redundant.
   - `orders/pages/BranchManagerOrdersPage.tsx` → `<OrdersPage role="admin" />`; `tables/pages/BranchManagerTablesPage.tsx` → `<TablesPage role="admin" />`; `inventory/pages/BranchManagerInventoryPage.tsx` → `<InventoryPage role="admin" />`; `reports/pages/BranchManagerAlertsPage.tsx` → Admin alerts (uses `getStaffDashboard` stockAlerts — see reports decision below).
5. **Page surgery — `useBranch` consumers** (must remove branch selector/logic):
   - `pages/LandingPage.tsx` — `selectedBranchId` (line 25) → remove (menu is global now).
   - `features/menu/pages/HomePage.tsx` (line 24), `features/menu/pages/MenuPage.tsx` (line 18: `branches, selectedBranchId, setSelectedBranchId`) — drop branch param from `listFoods` calls.
   - `features/menu/pages/MenuManagementPage.tsx` (line 347 `branches`, imports `BranchOverrideModal` line 42, renders it line 726) — remove override modal + any branch selects; food form should expose `availableQuantity` (backend supports it).
   - `features/menu/pages/BranchManagerMenuPage.tsx` — see 4 above.
   - `features/menu/components/StaffAvailabilityControls.tsx` — remove `useBranch` destructure (line 24-25), branch banner/select block (lines 129-153), `listFoods({branchId})` → `listFoods()`, `updateFoodAvailability(food.id, next, selectedBranchId)` → `(food.id, next)`, remove "No branch selected" guard.
   - `features/settings/pages/SettingsPage.tsx` (line 300 `useBranch`, 40 branch refs) — remove branch selector + `DeliveryManagementCard` render (line 555) + branch settings sections; keep global settings form (`getSettings/updateSettings`); delivery fee/flags are in global settings now. Check `paymentMethods` handling (backend forces mobile-only; settings response returns `['MOBILE']` uppercase — verify page tolerates).
   - `features/settings/pages/BranchSettingsPage.tsx` — DELETE (admin settings = global `SettingsPage`).
6. **CartPage** (`features/cart/pages/CartPage.tsx`): dine-in checkout MUST pass `tableId` — edit `createOrder` call in `handleProceedToPayment` to add `tableId: orderType === "dine-in" ? assignedTable?.id : undefined` (backend `order-checkout.service.ts:101` throws without tableId/reservationId for DINE_IN). `listTables()` call already matches new signature. Delivery quote usage already matches new adapter.
7. **InventoryPage** (`features/inventory/pages/InventoryPage.tsx`, prop `role: "staff" | "admin"`): remove `listRecipes/saveRecipe` usage (lines 53-54, 92, 186-188, 385 recipe UI), remove `category/sku/expiryDate/storageLocation` form fields (types deleted), hide create/delete for `staff` (CHEF route) — backend: create/update/delete/toggle ADMIN-only; receive/waste/count/adjust ADMIN+CHEF. Chef nav gets InventoryPage `role="staff"`.
8. **ReservationsPage** (`features/orders/pages/ReservationsPage.tsx`, pre-existing TS errors): adapt to new `reservationsApi` (required `tableId`, `reservationAt` ISO — combine date+time fields in page, or keep page fields and convert in page before calling). Tables select via `listTables()`.
9. **UsersPage / UserFormModal** (`features/users/pages/UsersPage.tsx` 5 refs, `components/UserFormModal.tsx`): role options now from `roleOptions` (4 roles) — remove SUPER_ADMIN/BRANCH_MANAGER literals and any branchMemberships UI. `usersApi` — check for branch params.
10. **Reports pages**: see decision below. `BranchManagerAlertsPage`, `WaiterDashboardPage`, `ChefDashboardPage`, `ChefTicketsPage` all consume rich `StaffDashboardData` via `getStaffDashboard()`.
11. **Specs referencing deleted code**: `features/branches/api/branchesApi.spec.ts` (delete with feature), `features/menu/api/menuApi.spec.ts` (branchId expectations — update), `features/settings/api/settingsApi.spec.ts` (branch settings — update/delete).
12. **Sidebar/i18n**: `shared/components/layout/Sidebar.tsx` `navTranslationMap` may contain branch/notification keys — harmless leftovers, tidy if time. `pages/LandingPage.tsx` also has SUPER_ADMIN/BRANCH_MANAGER refs (4) — update copy/CTAs to 4 roles.
13. **socket.io-client dependency**: only used by `lib/notificationSocket.ts` (deleting). Optionally remove from `frontend/package.json` in Step F.

### Reports mismatch — DECISION NEEDED / planned direction (was being investigated at save time)

Backend reality (`backend/apps/reporting-service/src/reports/reports.controller.ts` = `@Controller('reports')`):

- `GET /reports/dashboard/admin`, `GET /reports/dashboard/staff`, `GET /reports/overview`, `GET /reports/sales/*`, `GET /reports/menu/*`, `GET /reports/inventory/alerts`, etc.
- Frontend currently calls `/dashboard/admin` and `/reports/analytics` and `/reports?period=` — WRONG paths (gateway has no `dashboard` prefix; `/reports/analytics` does not exist). **Fix `reportsApi.ts` paths to `/reports/dashboard/admin` and `/reports/dashboard/staff`.**
- Backend `getAdminDashboard`/`getStaffDashboard` (`reports.service.ts:541/577`) return only small shapes: `{today:{sales:string, orders, completedOrders, pendingOrders, payments, cash/card/mobileAmount}, activeInventoryAlerts, branchCount}` / staff `{today:{sales, orders, completedOrders, pendingOrders, preparingOrders, readyOrders}, activeInventoryAlerts}`.
- Frontend pages expect RICH shapes (`AdminDashboardData`: `today.totalOrders/paidRevenue/activeOrders/ordersByType`, `inventory.lowStockItems`, `tables`, `delivery`, `topSelling`, `recentOrders`, `report`; `StaffDashboardData`: `operationalCounts`, `orders{pending,preparing,ready,outForDelivery,recent}`, `tables{list}`, `stockAlerts`, `recentActivity`) — pages read fields directly (e.g. `today.totalOrders.toLocaleString()` will crash on undefined). **These pages were already broken against the backend before the refactor.**
- Both backend dashboards call `assertReportsAccess` = ADMIN-only → WAITER/CHEF dashboards 403.

Planned fix (chosen direction, not yet implemented):

1. Frontend `reportsApi`: correct paths `/reports/dashboard/admin`, `/reports/dashboard/staff`.
2. Backend: relax ONLY `getStaffDashboard` to `ADMIN|WAITER|CHEF` (operational counts; admin/analytics/reports stay ADMIN-only) — aligns with spec (WAITER tracks status, CHEF views stock).
3. Backend: expand `getAdminDashboard`/`getStaffDashboard` return shapes to match frontend types using existing reporting aggregates (`DailySales`, `OrderStatistics` incl. `dineIn/takeaway/deliveryOrders`, `PaymentStatistics`, `MenuItemSales` for topSelling) + Catalog HTTP (`/inventory/low-stock` already fetched via `fetchLowStock(authorization)`; add `/tables`, `/menu` counts) + Order-service HTTP recentOrders (forward `authorization` header; graceful `[]` fallback). `recentActivity` → `[]` (no source). `delivery.feesCollectedToday` → 0 (not separable in aggregates).
   - Reporting schema: `backend/apps/reporting-service/prisma/schema.prisma` (models listed above; `InventoryAlerts` legacy table remains).
   - No backend tests assert dashboard shapes (checked: only `reporting-service.controller.spec.ts` hello test) — safe to expand.
4. `getAnalytics`/`ReportsPage`: backend has no `/reports/analytics`. Options: (a) compose `AnalyticsData` in `reportsApi.getAnalytics` from `/reports/overview` + `/reports/menu/top|least` + `/reports/sales/trend` + `/reports/inventory/alerts/summary` + Catalog inventory list; (b) simplify ReportsPage. (a) preferred but check `ReportsPage` field usage first (it uses `data.sales.salesByCategory`, `data.inventory.items` with sku/category — Catalog ingredients have no sku/category; adapter must fill `""`).
5. `getReport(period)` has no frontend callers (only definition) — either delete or map to overview; harmless to leave unused but path `/reports?period=` 404s if called. Prefer deleting.

### Backend shapes reference (verified)

- Catalog menu response (`menu-item-response.ts`): `{id,name,description,price,globalPrice,imageUrl,isAvailable,isManuallyAvailable,isStockOut,availableQuantity,categoryId,category{id,name},createdAt,updatedAt}`.
- Catalog settings response: `{name,phone,address,currency,taxRate,orderTypes:["DINE_IN",...],deliveryFee,paymentMethods:["MOBILE"],lowStockMinimum,maxDeliveryDistanceKm,minDeliveryOrderAmount,restaurantLat,restaurantLng,deliveryEnabled,dineInEnabled,takeawayEnabled}`; `GET /settings/delivery-quote?distanceKm=&amount=` → `{eligible, reason?, deliveryFee, distanceKm, amount, maxDeliveryDistanceKm, minDeliveryOrderAmount}`.
- Catalog ingredients response: `{id,name,unit,description,stock,minimum,unitCost,isActive,status,stockStatus,createdAt,updatedAt}`; movements `{...,type: PURCHASE|ADJUSTMENT|COUNT|WASTE, quantityChanged, previousQuantity, newQuantity, reason, userName, date}`.
- Catalog reservations response: `{id,tableId,tableName,tableSeats,customerId,customerName,customerPhone,partySize,reservationAt ISO,durationMinutes,status lowercase,orderId,notes,createdAt,updatedAt}`. Create DTO: `tableId` UUID required, `partySize`, `reservationAt` ISO date-string, optional `durationMinutes/customerName/customerPhone/customerId/notes`.
- Catalog reviews response: `{id,foodId,orderId,orderItemId,userId,userName,rating,comment?,status,moderatedById?,moderatedByName?,moderationReason?,moderatedAt?,createdAt,updatedAt}`; `GET /reviews/food/:id` → array; `GET /reviews/summary/:foodId` → `{foodId,averageRating,totalReviews,ratingDistribution}`; `GET /reviews` (ADMIN) → `{data, meta{page,limit,total,totalPages}}`; `GET /reviews/eligible-items` → `[{orderId,orderItemId,foodId,foodName}]`; `GET /reviews/my` → array; create DTO requires `foodId+orderId+orderItemId` UUIDs.
- Order create DTO (`order-service/src/orders/dto/create-order.dto.ts` 2nd file): `type` enum (transform accepts `dine-in`→`DINE_IN`), optional `tableId/reservationId/customerId/customerName/customerPhone/addressId/deliveryAddressText/latitude/longitude/paymentMethod`, `items[]`. DINE_IN requires tableId or reservationId (checkout service line 101). DELIVERY requires addressId or lat/lng+text.
- Gateway public routes include `GET /reviews/food/*`, `GET /reviews/summary/*`, `GET /settings/delivery-quote`, `GET /tables` (`backend/apps/api-gateway/src/proxy/public-routes.ts`).

## Step F (after E): infra/docs/seeds/smoke

- Docker Compose + `backend/scripts/start-all.mjs` (service scripts list already cleaned in D; compose not yet): remove inventory/workforce/engagement/notification services.
- Rewrite seeds: `backend/scripts/seed.mjs`, `backend/apps/catalog-service/prisma/seed.mjs` (still Branch/Category/Food/BranchFoodOverride/BranchSettings), `backend/apps/order-service/prisma/seed.mjs` (Order/RestaurantTable/Reservation/DeliveryTier/DeliveryConfig old schema).
- Drop orphan DB schemas `inventory`, `engagement`, `workforce`, `notification` (user runs infra; `prisma db push` done per-service in C/D).
- Docs: `RUNBOOK.md`, `AGENTS.md` (branch-isolation rule obsolete), `backend/docs/gateway.md`, `api-map.md`, `schema-split.md`, `open-questions.md`.
- Full verification: backend `nest build` all + backend vitest (23 files/106 tests at D) + frontend `npm.cmd run build` + `npm.cmd test`; grep gate for `SUPER_ADMIN|BRANCH_MANAGER|BranchMembership|branchId` in src (allow only interim `Outbox.branchId` storage column); alt-port live smoke (`PORT` env override works; do not disturb user stack on standard ports without asking).
- Known gaps (pre-existing decisions): Order has no payment-result consumer (payment-failure stock release not wired; release-on-cancel works); Reporting `InventoryAlerts` table remains but alerts derive from Catalog; DB `Outbox.branchId` columns remain interim (written `null`).

## Resume checklist for tomorrow

1. Read this file. `git status` — tree should be clean at the WIP checkpoint commit.
2. Continue Step E in order: deletions → layout → router/paths already done → page surgery list above → reports decision (backend dashboard expansion + staff-role relaxation + reportsApi path fixes).
3. Frontend verify: `npm.cmd run build` in `frontend/` (tsc -b && vite build), `npm.cmd test`. Fix compile errors page by page (compiler lists callers still passing branchId args to ordersApi/tablesApi/menuApi).
4. Commit Step E separately. Then Step F.
5. Pending decision: restore or keep deleted `frontend/public/LandingPage1.png` + `image.png`.

## Todo state at save

A ✅ B ✅ C ✅ C2/C3 ✅ D ✅ E 🔄 in_progress F ⏳ pending.
