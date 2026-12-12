-- Role consolidation 8 -> 5: HQ_MANAGER -> SUPER_ADMIN,
-- INVENTORY_CLERK -> BRANCH_MANAGER, CASHIER -> WAITER.
-- Postgres enums cannot drop/merge values in place, so the type is rebuilt
-- and existing values are mapped with CASE.

CREATE TYPE "Role_new" AS ENUM ('SUPER_ADMIN', 'BRANCH_MANAGER', 'WAITER', 'CHEF', 'CUSTOMER');

ALTER TABLE "User" ALTER COLUMN "globalRole" DROP DEFAULT;
ALTER TABLE "BranchMembership" ALTER COLUMN "role" DROP DEFAULT;

ALTER TABLE "User"
  ALTER COLUMN "globalRole" TYPE "Role_new"
  USING (
    CASE "globalRole"::text
      WHEN 'HQ_MANAGER' THEN 'SUPER_ADMIN'
      WHEN 'INVENTORY_CLERK' THEN 'BRANCH_MANAGER'
      WHEN 'CASHIER' THEN 'WAITER'
      ELSE "globalRole"::text
    END
  )::"Role_new";

ALTER TABLE "BranchMembership"
  ALTER COLUMN "role" TYPE "Role_new"
  USING (
    CASE "role"::text
      WHEN 'HQ_MANAGER' THEN 'SUPER_ADMIN'
      WHEN 'INVENTORY_CLERK' THEN 'BRANCH_MANAGER'
      WHEN 'CASHIER' THEN 'WAITER'
      ELSE "role"::text
    END
  )::"Role_new";

DROP TYPE "Role";
ALTER TYPE "Role_new" RENAME TO "Role";

ALTER TABLE "User" ALTER COLUMN "globalRole" SET DEFAULT 'CUSTOMER';
ALTER TABLE "BranchMembership" ALTER COLUMN "role" SET DEFAULT 'WAITER';
