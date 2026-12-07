# API Route Mapping

This document maps every route from the original monolith (now removed; see git history) to its owning service in the microservices architecture. The API Gateway routes requests to the appropriate service.

## Auth Routes

| Path | Method | Roles | Owner Service | Notes |
|------|--------|-------|---------------|-------|
| `/auth/register` | POST | Public | identity-service | Customer registration |
| `/auth/login` | POST | Public | identity-service | JWT authentication |
| `/auth/logout` | POST | Authenticated | identity-service | Stateless - client deletes token |
| `/auth/me` | GET | Authenticated | identity-service | Get current user profile |
| `/auth/me` | PATCH | Authenticated | identity-service | Update current user profile |
| `/auth/me/avatar` | POST/PATCH | Authenticated | identity-service | Upload avatar |
| `/auth/me/avatar` | DELETE | Authenticated | identity-service | Remove avatar |
| `/auth/password` | POST | Authenticated | identity-service | Change password |

## User Management Routes

| Path | Method | Roles | Owner Service | Notes |
|------|--------|-------|---------------|-------|
| `/users` | GET | SUPER_ADMIN, HQ_MANAGER | identity-service | List all users |
| `/users` | POST | SUPER_ADMIN, HQ_MANAGER | identity-service | Create user (admin) |
| `/users/:id` | PATCH | SUPER_ADMIN, HQ_MANAGER | identity-service | Update user |
| `/users/:id` | DELETE | SUPER_ADMIN, HQ_MANAGER | identity-service | Delete user |

## Address Routes

| Path | Method | Roles | Owner Service | Notes |
|------|--------|-------|---------------|-------|
| `/addresses` | GET | Authenticated | identity-service | List user's addresses |
| `/addresses/:id` | GET | Authenticated | identity-service | Get specific address |
| `/addresses` | POST | Authenticated | identity-service | Create address |
| `/addresses/:id` | PATCH | Authenticated | identity-service | Update address |
| `/addresses/:id/default` | PATCH | Authenticated | identity-service | Set default address |
| `/addresses/:id` | DELETE | Authenticated | identity-service | Delete address |

## Menu Routes

| Path | Method | Roles | Owner Service | Notes |
|------|--------|-------|---------------|-------|
| `/menu` | GET | Public | catalog-service | List all food items |
| `/menu/:id` | GET | Public | catalog-service | Get specific food item |
| `/menu` | POST | SUPER_ADMIN, HQ_MANAGER, BRANCH_MANAGER | catalog-service | Create food item |
| `/menu/:id` | PATCH | SUPER_ADMIN, HQ_MANAGER, BRANCH_MANAGER | catalog-service | Update food item |
| `/menu/:id` | DELETE | SUPER_ADMIN, HQ_MANAGER, BRANCH_MANAGER | catalog-service | Delete food item |
| `/menu/:id/availability` | PATCH | CASHIER, WAITER, BRANCH_MANAGER | catalog-service | Update food availability |
| `/menu/:id/image` | POST/PATCH | SUPER_ADMIN, HQ_MANAGER, BRANCH_MANAGER | catalog-service | Upload food image |

## Category Routes

| Path | Method | Roles | Owner Service | Notes |
|------|--------|-------|---------------|-------|
| `/categories` | GET | Public | catalog-service | List all categories |
| `/categories` | POST | SUPER_ADMIN, HQ_MANAGER, BRANCH_MANAGER | catalog-service | Create category |
| `/categories/:id` | PATCH | SUPER_ADMIN, HQ_MANAGER, BRANCH_MANAGER | catalog-service | Update category |
| `/categories/:id` | DELETE | SUPER_ADMIN, HQ_MANAGER, BRANCH_MANAGER | catalog-service | Delete category |

## Order Routes

| Path | Method | Roles | Owner Service | Notes |
|------|--------|-------|---------------|-------|
| `/orders` | GET | CASHIER, WAITER, BRANCH_MANAGER, SUPER_ADMIN, HQ_MANAGER | order-service | List all orders (paginated) |
| `/orders/mine` | GET | CUSTOMER | order-service | List current user's orders |
| `/orders/:id` | GET | Authenticated | order-service | Get specific order |
| `/orders` | POST | CUSTOMER | order-service | Create order |
| `/orders/:id/status` | PATCH | CASHIER, WAITER, BRANCH_MANAGER | order-service | Update order status |
| `/orders/:id/handover` | PATCH | CASHIER, WAITER | order-service | Handover order (delivery/pickup) |
| `/orders/:id/cancel` | POST | CUSTOMER | order-service | Cancel order |
| `/orders/:id/table` | PATCH | WAITER, BRANCH_MANAGER | order-service | Assign table to order |
| `/orders/cleanup-holds` | POST | CASHIER, WAITER, BRANCH_MANAGER, SUPER_ADMIN, HQ_MANAGER | order-service | Cleanup expired table holds |

## Payment Routes

| Path | Method | Roles | Owner Service | Notes |
|------|--------|-------|---------------|-------|
| `/payments` | GET | CASHIER, BRANCH_MANAGER, SUPER_ADMIN, HQ_MANAGER | payment-service | List all payments |
| `/payments` | POST | CASHIER, BRANCH_MANAGER, SUPER_ADMIN, HQ_MANAGER | payment-service | Record manual payment |
| `/payments/:id/verify` | POST | Public | payment-service | Verify payment |
| `/payments/verify/:txRef` | GET | Public | payment-service | Verify payment by transaction reference |
| `/payments/order/:orderId/initiate` | POST | Authenticated | payment-service | Initiate payment for order |
| `/payments/webhook/chapa` | POST | Public | payment-service | Chapa payment gateway webhook |

## Inventory Routes

| Path | Method | Roles | Owner Service | Notes |
|------|--------|-------|---------------|-------|
| `/inventory` | GET | INVENTORY_CLERK, BRANCH_MANAGER, SUPER_ADMIN, HQ_MANAGER | inventory-service | List inventory items |
| `/inventory/movements` | GET | INVENTORY_CLERK, BRANCH_MANAGER, SUPER_ADMIN, HQ_MANAGER | inventory-service | List stock movements |
| `/inventory/recipes` | GET | INVENTORY_CLERK, BRANCH_MANAGER, SUPER_ADMIN, HQ_MANAGER | inventory-service | List recipes |
| `/inventory/:id` | GET | INVENTORY_CLERK, BRANCH_MANAGER, SUPER_ADMIN, HQ_MANAGER | inventory-service | Get specific inventory item |
| `/inventory` | POST | SUPER_ADMIN, HQ_MANAGER, BRANCH_MANAGER | inventory-service | Create inventory item |
| `/inventory/:id` | PATCH | INVENTORY_CLERK, BRANCH_MANAGER, SUPER_ADMIN, HQ_MANAGER | inventory-service | Update inventory item |
| `/inventory/:id/status` | PATCH | SUPER_ADMIN, HQ_MANAGER, BRANCH_MANAGER | inventory-service | Toggle inventory item status |
| `/inventory/:id` | DELETE | SUPER_ADMIN, HQ_MANAGER, BRANCH_MANAGER | inventory-service | Delete inventory item |
| `/inventory/:id/receive` | POST | INVENTORY_CLERK, BRANCH_MANAGER, SUPER_ADMIN, HQ_MANAGER | inventory-service | Receive stock |
| `/inventory/:id/waste` | POST | INVENTORY_CLERK, BRANCH_MANAGER, SUPER_ADMIN, HQ_MANAGER | inventory-service | Record waste |
| `/inventory/:id/count` | POST | INVENTORY_CLERK, BRANCH_MANAGER, SUPER_ADMIN, HQ_MANAGER | inventory-service | Stock count |
| `/inventory/:id/adjust` | POST | SUPER_ADMIN, HQ_MANAGER, BRANCH_MANAGER | inventory-service | Manual adjustment |
| `/inventory/recipes/:foodId` | PUT | SUPER_ADMIN, HQ_MANAGER, BRANCH_MANAGER | inventory-service | Save recipe for food |

## Table Routes

| Path | Method | Roles | Owner Service | Notes |
|------|--------|-------|---------------|-------|
| `/tables` | GET | CUSTOMER, STAFF, ADMIN | order-service | List all tables |
| `/tables` | POST | ADMIN | order-service | Create table |
| `/tables/:id` | PATCH | ADMIN | order-service | Update table |
| `/tables/:id/status` | PATCH | STAFF, ADMIN | order-service | Update table status |
| `/tables/:id` | DELETE | ADMIN | order-service | Delete table |

## Delivery Routes

| Path | Method | Roles | Owner Service | Notes |
|------|--------|-------|---------------|-------|
| `/delivery/config` | GET | Public | catalog-service | Get delivery configuration |
| `/delivery/config` | PATCH | ADMIN | catalog-service | Update delivery configuration |
| `/delivery/tiers` | GET | Public | catalog-service | Get delivery tiers |
| `/delivery/tiers` | POST | ADMIN | catalog-service | Create delivery tier |
| `/delivery/tiers/:id` | PATCH | ADMIN | catalog-service | Update delivery tier |
| `/delivery/tiers/:id` | DELETE | ADMIN | catalog-service | Delete delivery tier |
| `/delivery/quote` | POST | Public | catalog-service | Calculate delivery quote |

## Review Routes

| Path | Method | Roles | Owner Service | Notes |
|------|--------|-------|---------------|-------|
| `/reviews/food/:foodId` | GET | Public | engagement-service | Get reviews for food item |
| `/reviews/eligible-items` | GET | CUSTOMER | engagement-service | Get eligible items for review |
| `/reviews/my` | GET | CUSTOMER | engagement-service | Get current user's reviews |
| `/reviews` | POST | CUSTOMER | engagement-service | Create review |
| `/reviews/:id` | PATCH | CUSTOMER | engagement-service | Update own review |
| `/reviews/:id` | DELETE | CUSTOMER, ADMIN | engagement-service | Delete review |
| `/reviews/summary` | GET | STAFF, ADMIN | engagement-service | Get ratings summary |
| `/reviews/admin` | GET | ADMIN | engagement-service | Admin review list with filters |
| `/reviews/:id/moderate` | PATCH | ADMIN | engagement-service | Moderate review (hide/restore) |

## Notification Routes

| Path | Method | Roles | Owner Service | Notes |
|------|--------|-------|---------------|-------|
| `/notifications` | GET | Authenticated | notification-service | Get paginated notifications |
| `/notifications/unread-count` | GET | Authenticated | notification-service | Get unread count |
| `/notifications/:id/read` | PATCH | Authenticated | notification-service | Mark notification as read |
| `/notifications/mark-all-read` | PATCH | Authenticated | notification-service | Mark all as read |

## Settings Routes

| Path | Method | Roles | Owner Service | Notes |
|------|--------|-------|---------------|-------|
| `/settings` | GET | Public | catalog-service | Get global settings |
| `/settings` | PATCH | ADMIN | catalog-service | Update global settings |

## Report Routes

| Path | Method | Roles | Owner Service | Notes |
|------|--------|-------|---------------|-------|
| `/reports/analytics` | GET | ADMIN | reporting-service | Get analytics data |
| `/reports` | GET | ADMIN | reporting-service | Get reports (daily/weekly/monthly) |
| `/dashboard/admin` | GET | ADMIN | reporting-service | Admin dashboard |
| `/dashboard/staff` | GET | STAFF, ADMIN | reporting-service | Staff dashboard |

## Health Routes

| Path | Method | Roles | Owner Service | Notes |
|------|--------|-------|---------------|-------|
| `/health` | GET | Public | All services | Health check endpoint |

## New Routes to Add

### Identity Service
| Path | Method | Roles | Notes |
|------|--------|-------|-------|
| `/branches` | GET | ADMIN | List all branches |
| `/branches` | POST | ADMIN | Create branch |
| `/branches/:id` | GET | ADMIN | Get branch details |
| `/branches/:id` | PATCH | ADMIN | Update branch |
| `/branches/:id` | DELETE | ADMIN | Delete branch |
| `/users/:id/branches` | GET | ADMIN | Get user branch memberships |
| `/users/:id/branches` | POST | ADMIN | Add user to branch with role |
| `/users/:id/branches/:branchId` | DELETE | ADMIN | Remove user from branch |

### Catalog Service
| Path | Method | Roles | Notes |
|------|--------|-------|-------|
| `/menu/:id/overrides` | GET | ADMIN | Get branch-specific overrides for food |
| `/menu/:id/overrides` | POST | ADMIN | Create branch override for food |
| `/menu/:id/overrides/:branchId` | PATCH | ADMIN | Update branch override |
| `/menu/:id/overrides/:branchId` | DELETE | ADMIN | Delete branch override |
| `/settings/branch/:branchId` | GET | ADMIN | Get branch-specific settings |
| `/settings/branch/:branchId` | PATCH | ADMIN | Update branch-specific settings |

### Order Service
| Path | Method | Roles | Notes |
|------|--------|-------|-------|
| `/reservations` | GET | CUSTOMER, STAFF, ADMIN | List reservations |
| `/reservations` | POST | CUSTOMER | Create reservation |
| `/reservations/:id` | GET | CUSTOMER, STAFF, ADMIN | Get reservation |
| `/reservations/:id` | PATCH | CUSTOMER, STAFF, ADMIN | Update reservation |
| `/reservations/:id` | DELETE | CUSTOMER, ADMIN | Cancel reservation |

### Kitchen Service
| Path | Method | Roles | Notes |
|------|--------|-------|-------|
| `/kitchen/tickets` | GET | CHEF, STAFF, ADMIN | List kitchen tickets |
| `/kitchen/tickets/:id` | GET | CHEF, STAFF, ADMIN | Get ticket details |
| `/kitchen/tickets/:id/status` | PATCH | CHEF | Update ticket status |
| `/kitchen/tickets/:id/items/:itemId/status` | PATCH | CHEF | Update item status |

### Inventory Service
| Path | Method | Roles | Notes |
|------|--------|-------|-------|
| `/suppliers` | GET | ADMIN | List suppliers |
| `/suppliers` | POST | ADMIN | Create supplier |
| `/suppliers/:id` | GET | ADMIN | Get supplier |
| `/suppliers/:id` | PATCH | ADMIN | Update supplier |
| `/suppliers/:id` | DELETE | ADMIN | Delete supplier |
| `/purchase-orders` | GET | ADMIN | List purchase orders |
| `/purchase-orders` | POST | ADMIN | Create purchase order |
| `/purchase-orders/:id` | GET | ADMIN | Get purchase order |
| `/purchase-orders/:id` | PATCH | ADMIN | Update purchase order |
| `/purchase-orders/:id/receive` | POST | ADMIN | Receive purchase order |
| `/transfers` | GET | ADMIN | List stock transfers |
| `/transfers` | POST | ADMIN | Create stock transfer |
| `/transfers/:id` | GET | ADMIN | Get transfer |
| `/transfers/:id/approve` | PATCH | ADMIN | Approve transfer |
| `/transfers/:id/receive` | PATCH | ADMIN | Receive transfer |

### Workforce Service
| Path | Method | Roles | Notes |
|------|--------|-------|-------|
| `/employees` | GET | ADMIN | List employees |
| `/employees` | POST | ADMIN | Create employee |
| `/employees/:id` | GET | ADMIN | Get employee |
| `/employees/:id` | PATCH | ADMIN | Update employee |
| `/shifts` | GET | ADMIN | List shifts |
| `/shifts` | POST | ADMIN | Create shift |
| `/shifts/:id` | PATCH | ADMIN | Update shift |
| `/shifts/:id` | DELETE | ADMIN | Delete shift |
| `/shifts/assignments` | GET | ADMIN | List shift assignments |
| `/shifts/assignments` | POST | ADMIN | Create shift assignment |
| `/shifts/assignments/:id` | DELETE | ADMIN | Delete shift assignment |
| `/timeclock/entries` | GET | ADMIN | List time clock entries |
| `/timeclock/clock-in` | POST | STAFF | Clock in |
| `/timeclock/clock-out` | POST | STAFF | Clock out |

### Engagement Service
| Path | Method | Roles | Notes |
|------|--------|-------|-------|
| `/loyalty/programs` | GET | ADMIN | List loyalty programs |
| `/loyalty/programs` | POST | ADMIN | Create loyalty program |
| `/loyalty/programs/:id` | PATCH | ADMIN | Update loyalty program |
| `/loyalty/memberships` | GET | CUSTOMER | Get my loyalty memberships |
| `/loyalty/memberships` | POST | ADMIN | Enroll customer in program |
| `/loyalty/transactions` | GET | CUSTOMER | Get loyalty transactions |
| `/promotions` | GET | PUBLIC | List active promotions |
| `/promotions` | POST | ADMIN | Create promotion |
| `/promotions/:id` | PATCH | ADMIN | Update promotion |
| `/promotions/:id` | DELETE | ADMIN | Delete promotion |

## API Gateway Routing

The API Gateway will:
1. Extract the `x-branch-id` header from requests
2. Route requests to the appropriate service based on the path prefix
3. Apply authentication and authorization checks
4. Forward the `x-branch-id` header to downstream services
5. Handle service timeouts and circuit breaking
6. Aggregate responses when needed (e.g., dashboard endpoints)

Path prefixes for routing:
- `/auth/*`, `/users/*`, `/addresses/*` → identity-service
- `/menu/*`, `/categories/*`, `/delivery/*`, `/settings/*` → catalog-service
- `/orders/*`, `/tables/*`, `/reservations/*` → order-service
- `/kitchen/*` → kitchen-service
- `/payments/*` → payment-service
- `/inventory/*`, `/suppliers/*`, `/purchase-orders/*`, `/transfers/*` → inventory-service
- `/employees/*`, `/shifts/*`, `/timeclock/*` → workforce-service
- `/reviews/*`, `/loyalty/*`, `/promotions/*` → engagement-service
- `/notifications/*` → notification-service
- `/reports/*`, `/dashboard/*` → reporting-service
