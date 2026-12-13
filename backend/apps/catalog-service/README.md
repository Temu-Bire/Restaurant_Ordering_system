# Catalog Service

Port **3012**, schema `catalog`. Owns the single global restaurant catalog: menu items
and categories, global settings (incl. delivery quote), ingredient stock, tables,
reservations, and reviews. There are no branches — one menu, one settings row.

## Responsibilities

- Menu CRUD with `availableQuantity` (`null` = unlimited), category management,
  manual availability toggles, and menu image uploads.
- Atomic quantity reservation for checkout: `POST /menu/:id/reserve` decrements only
  when available (409 otherwise); `POST /menu/:id/release` returns quantities.
- Global `Settings` singleton + `GET /settings/delivery-quote?distanceKm=&amount=`.
- Ingredients/stock ledger (`/inventory`, `/inventory/movements`) with
  receive/waste/count/adjust movements.
- Restaurant tables (`/tables`), reservations (`/reservations`, DELETE soft-cancels),
  and reviews (`/reviews`) with customer eligibility checks against Order-service and
  ADMIN moderation.

## API summary

| Area | Routes | Access |
|---|---|---|
| Menu | `GET /menu`, `GET /menu/:id` | Public |
| Menu | `POST /menu`, `PATCH /menu/:id`, `DELETE /menu/:id`, `POST /menu/:id/image` | ADMIN |
| Menu | `PATCH /menu/:id/manual-availability` | ADMIN, WAITER, CHEF |
| Menu | `POST /menu/:id/reserve`, `POST /menu/:id/release` | Authenticated |
| Categories | `GET /categories` public; create/update/delete ADMIN | |
| Settings | `GET /settings` public; `PATCH /settings` ADMIN; `GET /settings/delivery-quote` public | |
| Inventory | `GET /inventory*` ADMIN+CHEF; mutations ADMIN (+CHEF for movements) | |
| Tables | `GET /tables` public; create/update ADMIN+WAITER; delete ADMIN | |
| Reservations | authenticated CRUD; DELETE soft-cancels | |
| Reviews | `GET /reviews/food/:id`, `/reviews/summary/:foodId` public; create/list-mine CUSTOMER; list/moderate ADMIN | |

Full details: `backend/docs/api-map.md`. Roles are exactly
`ADMIN | WAITER | CHEF | CUSTOMER` (see `backend/AGENTS.md`).

## Events

Publishes/consumes domain events via the transactional outbox (see `libs/contracts`).
The old `BRANCH_*` and `STOCK_*` events and the inventory stock consumer were removed
in the branchless refactor; stock is reserved synchronously over HTTP by Order-service.
