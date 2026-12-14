import * as bcrypt from 'bcryptjs';
import { Role } from '@app/contracts';
import type { PrismaService } from '../prisma/prisma.service.js';

const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD ?? 'password123';

interface DemoUser {
  email: string;
  fullName: string;
  role: Role;
}

const DEMO_USERS: DemoUser[] = [
  { email: 'admin@habesha.com', fullName: 'Selam Tesfaye', role: Role.ADMIN },
  { email: 'waiter@habesha.com', fullName: 'Abel Mekonnen', role: Role.WAITER },
  { email: 'chef@habesha.com', fullName: 'Tigist Haile', role: Role.CHEF },
  { email: 'dawit@email.com', fullName: 'Dawit Bekele', role: Role.CUSTOMER },
];

export function isDemoSeedingEnabled(): boolean {
  if (process.env.SEED_DEMO_USERS === 'false') {
    return false;
  }
  return process.env.NODE_ENV !== 'production' || process.env.SEED_DEMO_USERS === 'true';
}

/**
 * Idempotent: creates missing demo users without touching existing accounts,
 * so re-running the service is safe.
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

    await prisma.user.create({
      data: {
        email: demo.email,
        password: passwordHash,
        fullName: demo.fullName,
        globalRole: demo.role as any,
        isActive: true,
      },
    });
    created += 1;
  }

  logger.log(
    created > 0
      ? `Demo users seeded: ${created} created (password from SEED_DEMO_PASSWORD, default "password123")`
      : 'Demo users already present - nothing to seed',
  );
}
