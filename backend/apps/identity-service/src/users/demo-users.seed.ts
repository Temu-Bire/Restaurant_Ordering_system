import * as bcrypt from 'bcryptjs';
import { Role } from '@app/contracts';
import type { PrismaService } from '../prisma/prisma.service.js';

/**
 * Deterministic branch id so demo memberships in identity-service point at the
 * branch seeded by catalog-service.
 */
export const DEMO_BRANCH_ID =
  process.env.SEED_DEMO_BRANCH_ID ?? '11111111-1111-4111-8111-111111111111';

const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD ?? 'password123';

interface DemoUser {
  email: string;
  fullName: string;
  role: Role;
  branchScoped: boolean;
}

const DEMO_USERS: DemoUser[] = [
  { email: 'admin@habesha.com', fullName: 'Selam Tesfaye', role: Role.SUPER_ADMIN, branchScoped: false },
  { email: 'hq@habesha.com', fullName: 'Meron Alemu', role: Role.HQ_MANAGER, branchScoped: false },
  { email: 'staff@habesha.com', fullName: 'Yonas Girma', role: Role.BRANCH_MANAGER, branchScoped: true },
  { email: 'cashier@habesha.com', fullName: 'Hanna Bekele', role: Role.CASHIER, branchScoped: true },
  { email: 'waiter@habesha.com', fullName: 'Abel Mekonnen', role: Role.WAITER, branchScoped: true },
  { email: 'chef@habesha.com', fullName: 'Tigist Haile', role: Role.CHEF, branchScoped: true },
  { email: 'inventory@habesha.com', fullName: 'Samuel Tadesse', role: Role.INVENTORY_CLERK, branchScoped: true },
  { email: 'dawit@email.com', fullName: 'Dawit Bekele', role: Role.CUSTOMER, branchScoped: false },
];

export function isDemoSeedingEnabled(): boolean {
  if (process.env.SEED_DEMO_USERS === 'false') {
    return false;
  }
  return process.env.NODE_ENV !== 'production' || process.env.SEED_DEMO_USERS === 'true';
}

/**
 * Idempotent: creates missing demo users and their branch memberships without
 * touching existing accounts, so re-running the service is safe.
 */
export async function seedDemoUsers(
  prisma: PrismaService,
  logger: { log(message: string): void },
): Promise<void> {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  let created = 0;

  for (const demo of DEMO_USERS) {
    const existing = await prisma.user.findUnique({
      where: { email: demo.email },
    });

    if (existing) {
      continue;
    }

    const user = await prisma.user.create({
      data: {
        email: demo.email,
        password: passwordHash,
        fullName: demo.fullName,
        globalRole: demo.role,
        isActive: true,
      },
    });
    created += 1;

    if (demo.branchScoped) {
      await prisma.branchMembership.create({
        data: {
          userId: user.id,
          branchId: DEMO_BRANCH_ID,
          role: demo.role,
          isDefault: true,
        },
      });
    }
  }

  logger.log(
    created > 0
      ? `Demo users seeded: ${created} created (password from SEED_DEMO_PASSWORD, default "password123")`
      : 'Demo users already present - nothing to seed',
  );
}
