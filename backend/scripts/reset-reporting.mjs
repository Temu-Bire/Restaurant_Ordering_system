/**
 * Reset the reporting-service aggregate snapshot.
 *
 * Reporting is event-driven: every row in the `reporting` schema is derived
 * from order/payment/kitchen events. This script truncates those aggregates
 * (and the reporting Inbox/Outbox/ProcessedEvent bookkeeping) so a long-lived
 * development database no longer shows numbers produced by earlier test runs.
 *
 * It never touches the source-of-truth schemas (orders, payment, catalog, ...).
 * New events will repopulate the dashboard as orders are placed.
 *
 * Usage:
 *   node backend/scripts/reset-reporting.mjs --yes
 */
import { createRequire } from 'node:module';

const require = createRequire(new URL('../package.json', import.meta.url));
const { Client } = require('pg');

if (!process.argv.includes('--yes')) {
  console.log('This truncates every reporting aggregate table.');
  console.log('Re-run with --yes to confirm: node backend/scripts/reset-reporting.mjs --yes');
  process.exit(0);
}

function connectionString() {
  const raw =
    process.env.REPORTING_DATABASE_URL ||
    process.env.DATABASE_URL ||
    'postgresql://postgres:devpostgres@localhost:5433/restaurant_ordering?schema=reporting';
  const url = new URL(raw);
  // `schema` is a Prisma-only query parameter; pg connects to the database.
  url.searchParams.delete('schema');
  return url.toString();
}

const client = new Client({ connectionString: connectionString() });
await client.connect();

try {
  const tables = await client.query(
    `select table_name
       from information_schema.tables
      where table_schema = 'reporting'
        and table_type = 'BASE TABLE'
        and table_name <> '_prisma_migrations'
      order by table_name`,
  );

  if (tables.rows.length === 0) {
    console.log('No reporting tables found; nothing to reset.');
  } else {
    const list = tables.rows
      .map(({ table_name }) => `reporting."${table_name}"`)
      .join(', ');
    await client.query(`truncate table ${list} restart identity cascade`);
    console.log(`Reset ${tables.rows.length} reporting table(s):`);
    console.log(`  ${tables.rows.map((r) => r.table_name).join(', ')}`);
  }
  console.log('Reporting snapshot is empty; aggregates rebuild from new events.');
} finally {
  await client.end();
}
