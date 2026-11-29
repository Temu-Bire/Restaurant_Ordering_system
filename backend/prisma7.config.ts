import 'dotenv/config';
import { defineConfig } from 'prisma/config';

const FALLBACK_URL =
  'postgresql://postgres:postgres@localhost:5432/arif_food?schema=public';

/**
 * Migrations must run on a direct (session) connection: Neon's pooler runs in
 * transaction mode and cannot hold Prisma's advisory lock, which makes
 * `prisma migrate deploy` hang and fail with P1002.
 */
function migrateUrl(): string {
  const raw =
    process.env.DIRECT_URL ||
    process.env.DATABASE_URL_UNPOOLED ||
    process.env.DATABASE_URL ||
    FALLBACK_URL;

  try {
    const url = new URL(raw);
    // Neon exposes the direct endpoint on the same host without "-pooler".
    if (url.hostname.includes('-pooler.') && url.hostname.endsWith('.neon.tech')) {
      url.hostname = url.hostname.replace('-pooler.', '.');
    }
    if (!url.searchParams.has('connect_timeout')) {
      // Neon free tier suspends idle computes; allow time for cold starts.
      url.searchParams.set('connect_timeout', '30');
    }
    return url.toString();
  } catch {
    return raw;
  }
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: migrateUrl(),
  },
});