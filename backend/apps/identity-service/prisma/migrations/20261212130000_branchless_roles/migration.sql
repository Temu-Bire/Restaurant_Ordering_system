-- Branchless 4-role refactor: drop BranchMembership entirely and rebuild
-- the Role enum with exactly ADMIN/WAITER/CHEF/CUSTOMER.
-- SUPER_ADMIN and BRANCH_MANAGER both map to ADMIN.

DROP TABLE IF EXISTS "BranchMembership";

CREATE TYPE "Role_new" AS ENUM ('ADMIN', 'WAITER', 'CHEF', 'CUSTOMER');

ALTER TABLE "User" ALTER COLUMN "globalRole" DROP DEFAULT;

ALTER TABLE "User"
  ALTER COLUMN "globalRole" TYPE "Role_new"
  USING (
    CASE "globalRole"::text
      WHEN 'SUPER_ADMIN' THEN 'ADMIN'
      WHEN 'BRANCH_MANAGER' THEN 'ADMIN'
      ELSE "globalRole"::text
    END
  )::"Role_new";

DROP TYPE "Role";
ALTER TYPE "Role_new" RENAME TO "Role";

ALTER TABLE "User" ALTER COLUMN "globalRole" SET DEFAULT 'CUSTOMER';
