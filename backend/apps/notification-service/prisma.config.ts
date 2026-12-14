import 'dotenv/config';
import { defineConfig } from 'prisma/config';

const FALLBACK_URL =
  'postgresql://postgres:devpostgres@localhost:5433/restaurant_ordering?schema=notification';

function migrateUrl(): string {
  const raw =
    process.env.DIRECT_URL ||
    process.env.DATABASE_URL_UNPOOLED ||
    process.env.DATABASE_URL ||
    FALLBACK_URL;

  try {
    const url = new URL(raw);
    if (url.hostname.includes('-pooler.') && url.hostname.endsWith('.neon.tech')) {
      url.hostname = url.hostname.replace('-pooler.', '.');
    }
    if (!url.searchParams.has('connect_timeout')) {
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
  },
  datasource: {
    url: migrateUrl(),
  },
});
