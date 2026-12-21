/**
 * Drop PostgreSQL schemas left behind by removed services and abandoned
 * migration folders. Safe to run repeatedly: only empty/known orphan schemas
 * in the list are dropped.
 *
 * Removed services: inventory, workforce, engagement.
 * Abandoned per-service migration schemas: kitchen_mig, payment_mig,
 * reporting_mig.
 *
 * Usage:
 *   node backend/scripts/drop-orphan-schemas.mjs --yes
 */
import { createRequire } from 'node:module';

const require = createRequire(new URL('../package.json', import.meta.url));
const { Client } = require('pg');

const ORPHAN_SCHEMAS = [
  'inventory',
  'engagement',
  'workforce',
  'kitchen_mig',
  'payment_mig',
  'reporting_mig',
];

if (!process.argv.includes('--yes')) {
  console.log(`This drops these schemas if present: ${ORPHAN_SCHEMAS.join(', ')}`);
  console.log('Re-run with --yes to confirm: node backend/scripts/drop-orphan-schemas.mjs --yes');
  process.exit(0);
}

function connectionString() {
  const raw =
    process.env.DATABASE_URL ||
    'postgresql://postgres:devpostgres@localhost:5433/restaurant_ordering';
  const url = new URL(raw);
  url.searchParams.delete('schema');
  return url.toString();
}

const client = new Client({ connectionString: connectionString() });
await client.connect();

try {
  for (const schema of ORPHAN_SCHEMAS) {
    const exists = await client.query(
      `select 1 from information_schema.schemata where schema_name = $1`,
      [schema],
    );
    if (exists.rowCount === 0) {
      console.log(`- ${schema}: not present`);
      continue;
    }

    const tables = await client.query(
      `select table_name
         from information_schema.tables
        where table_schema = $1
          and table_type = 'BASE TABLE'
          and table_name <> '_prisma_migrations'`,
      [schema],
    );
    if (tables.rowCount > 0) {
      console.warn(
        `- ${schema}: kept because it still has tables (${tables.rows
          .map((r) => r.table_name)
          .join(', ')})`,
      );
      continue;
    }

    await client.query(`drop schema "${schema}" cascade`);
    console.log(`- ${schema}: dropped`);
  }
} finally {
  await client.end();
}
