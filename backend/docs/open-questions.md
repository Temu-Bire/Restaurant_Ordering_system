# Open Questions for Approval

This document lists open questions and design decisions that need approval before proceeding with implementation.

## 1. Branch Model Design

**Question:** Should `Branch` be a separate model in identity-service, or should it be part of catalog-service?

**Options:**
- **Option A:** Branch in identity-service (user authentication and branch membership are tightly coupled)
- **Option B:** Branch in catalog-service (branch settings, delivery tiers, and restaurant config are catalog concerns)

**Recommendation:** Option A - Branch in identity-service, with catalog-service maintaining a snapshot or querying via HTTP when needed. This keeps user authentication and authorization together.

## 2. Branch-Specific Data Architecture

**Question:** How should branch-specific overrides (food prices, availability, settings) be modeled?

**Options:**
- **Option A:** Override tables (e.g., `BranchFoodOverride`, `BranchSettings`) with null in base table meaning "use global default"
- **Option B:** Single table with branchId column, and a special branch ID for "global/default" values
- **Option C:** Base table has global values, override tables have branch-specific values, merge at query time

**Recommendation:** Option C - Base tables have global/default values, override tables have branch-specific values. This is clearer and easier to audit.

## 3. Stock Reservation Pattern

**Question:** Should stock be reserved immediately when an order is placed, or only when confirmed?

**Options:**
- **Option A:** Reserve on order placement (risk of unconfirmed orders holding stock)
- **Option B:** Reserve on order confirmation (risk of stock running out between placement and confirmation)
- **Option C:** Soft reserve on placement (with expiration), hard reserve on confirmation

**Recommendation:** Option C - Soft reserve with 15-minute expiration on placement, convert to hard reserve on confirmation. This balances availability and inventory accuracy.

## 4. Payment and Order Coupling

**Question:** Should Payment be 1:1 with Order, or can an order have multiple payments (partial payments, split payments)?

**Current State:** 1:1 relation in monolith (Payment has unique orderId)

**Options:**
- **Option A:** Keep 1:1 (simpler, but limits split payments)
- **Option B:** Allow 1:N (more flexible, but more complex)

**Recommendation:** Option A for MVP, Option B for future enhancement. Keep 1:1 in initial microservices architecture.

## 5. Review Moderation Workflow

**Question:** Who can moderate reviews, and should there be an approval workflow?

**Current State:** Admin can hide/show reviews with a reason.

**Options:**
- **Option A:** Keep current - Admin only, instant hide/show
- **Option B:** Branch Manager can moderate for their branch, Super Admin for all
- **Option C:** Add approval workflow - reviews hidden by default, require approval to show

**Recommendation:** Option B - Branch Managers can moderate their branch's reviews, Super Admin can moderate all. No approval workflow needed.

## 6. Notification Delivery Channels

**Question:** Should notification-service handle email/SMS delivery directly, or delegate to a separate service?

**Options:**
- **Option A:** notification-service handles all delivery (email, SMS, push, in-app)
- **Option B:** notification-service manages subscriptions and in-app, delegates email/SMS to external providers
- **Option C:** Separate messaging-service for all delivery channels

**Recommendation:** Option B - notification-service manages in-app notifications and subscribes to events, delegates email/SMS to external providers (SendGrid, Twilio) via direct API calls.

## 7. Reporting Service Data Access

**Question:** How should reporting-service access data from other services?

**Options:**
- **Option A:** HTTP calls to each service with timeout (real-time data)
- **Option B:** Event-driven aggregation (reporting-service subscribes to events and builds local tables)
- **Option C:** Hybrid - real-time for current data, event-driven for historical aggregations

**Recommendation:** Option C - Hybrid approach. Real-time HTTP calls for dashboard (current orders, today's sales), event-driven aggregations for historical reports (daily/weekly/monthly).

## 8. Kitchen Ticket Creation Timing

**Question:** When should a kitchen ticket be created?

**Options:**
- **Option A:** On order placement (kitchen sees it immediately, even if not confirmed)
- **Option B:** On order confirmation (kitchen only sees confirmed orders)
- **Option C:** On status change to PREPARING (kitchen sees it when staff is ready)

**Recommendation:** Option B - On order confirmation. This avoids kitchen preparing orders that might be cancelled.

## 9. RecipeLine Ownership

**Question:** Should RecipeLine be owned by catalog-service or inventory-service?

**Current Schema:** RecipeLine links Food (catalog) to Ingredient (inventory).

**Options:**
- **Option A:** catalog-service owns it (recipes are menu/food concerns)
- **Option B:** inventory-service owns it (recipes are for stock calculation)
- **Option C:** Split - catalog-service manages the recipe definition, inventory-service manages the ingredient mapping

**Recommendation:** Option A - catalog-service owns RecipeLine. Recipes are part of the menu definition. Inventory-service can query catalog-service or maintain a snapshot of ingredient usage.

## 10. Role Migration Strategy

**Question:** How should existing users be migrated from old roles (CUSTOMER, STAFF, ADMIN) to new granular roles?

**Options:**
- **Option A:** Admin maps to SUPER_ADMIN, STAFF maps to BRANCH_MANAGER (ask them to specify later)
- **Option B:** Add a migration UI where admins assign specific roles to each staff member
- **Option C:** Keep old roles in JWT for backward compatibility, require re-assignment for new features

**Recommendation:** Option B - Migration UI or script where admins assign specific roles. Default mapping: ADMIN → SUPER_ADMIN, STAFF → BRANCH_MANAGER (can be changed).

## 11. Loyalty and Promotion Placement

**Question:** Should loyalty programs and promotions be in engagement-service or a separate marketing-service?

**Options:**
- **Option A:** engagement-service (all customer engagement features together)
- **Option B:** Separate marketing-service (loyalty and promotions are marketing concerns)

**Recommendation:** Option A - engagement-service. Keeps customer-related features together. Can split later if complexity grows.

## 12. Transactional Outbox Implementation

**Question:** Should each service implement its own outbox table, or should there be a shared messaging infrastructure?

**Options:**
- **Option A:** Each service has its own outbox table in its database
- **Option B:** Shared messaging-service with a central outbox
- **Option C:** libs/messaging provides outbox utilities, each service uses its own table

**Recommendation:** Option C - libs/messaging provides outbox pattern utilities (outbox table schema, publisher helper), each service has its own outbox table in its database. This keeps services autonomous while sharing the pattern.

## 13. Event Schema Evolution

**Question:** How should event schema changes be handled (versioning)?

**Options:**
- **Option A:** Semantic versioning in event type (e.g., `order.placed.v2`)
- **Option B:** Version field in envelope (current approach), consumers handle multiple versions
- **Option C:** Breaking changes require new event type, non-breaking changes add optional fields

**Recommendation:** Option C - Breaking changes create new event type (e.g., `order.placed.v2`), non-breaking changes add optional fields. Consumers should handle missing optional fields gracefully.

## 14. API Gateway Authentication

**Question:** Should API Gateway handle JWT validation, or should each service validate JWTs?

**Options:**
- **Option A:** API Gateway validates JWT and passes user context to services
- **Option B:** Each service validates JWT independently
- **Option C:** API Gateway validates and passes user context, services can optionally re-validate

**Recommendation:** Option A - API Gateway validates JWT and passes user context (userId, role, branchId) in headers. Services trust the gateway. This reduces JWT validation overhead and simplifies service code.

## 15. Database per Service or Shared Database?

**Question:** Should each service have its own database, or share a database instance with separate schemas?

**Options:**
- **Option A:** Separate database instance per service (true isolation, but more infrastructure)
- **Option B:** Shared database instance, separate schema per service (easier infrastructure, but potential coupling)
- **Option C:** Shared database instance, separate tables with service prefix (e.g., `order_orders`, `catalog_food`)

**Recommendation:** Option A - Separate database instance per service (or at minimum separate databases within the same PostgreSQL instance). This is critical for the "one database per service" rule.

## 16. Frontend Migration Strategy

**Question:** How should the frontend be migrated to use the new microservices?

**Options:**
- **Option A:** Big bang - switch all API calls to API Gateway at once
- **Option B:** Gradual - route by route, with API Gateway proxying to monolith for unimplemented routes
- **Option C:** Feature flags - toggle between monolith and microservices per feature

**Recommendation:** Option B - Gradual migration. API Gateway proxies to monolith for unimplemented routes, gradually switch routes to microservices as they're implemented.

## 17. File Storage (Images, Avatars)

**Question:** Where should uploaded files (food images, avatars) be stored?

**Options:**
- **Option A:** Local storage in each service (not recommended for distributed systems)
- **Option B:** Shared S3 bucket with service-specific prefixes
- **Option C:** Separate file-storage-service

**Recommendation:** Option B - Shared S3 bucket with service-specific prefixes (e.g., `catalog/food-images/`, `identity/avatars/`). Simpler than a separate service, better than local storage.

## 18. Real-time Features (WebSocket)

**Question:** How should real-time features (order status updates, kitchen tickets) be handled?

**Options:**
- **Option A:** Each service has its own WebSocket server
- **Option B:** API Gateway handles WebSocket connections and routes messages
- **Option C:** Separate realtime-service using Socket.IO or similar

**Recommendation:** Option B - API Gateway handles WebSocket connections, services publish events, gateway pushes to clients. This keeps services stateless and simplifies client connection management.

## Approval Required

Please review the above questions and provide:
1. Approval of recommendations, or
2. Alternative choices with reasoning, or
3. Additional questions to consider

Once approved, proceed with implementation of the microservices architecture based on the decisions.
