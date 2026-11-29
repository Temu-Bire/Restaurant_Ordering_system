import { spawnSync } from 'node:child_process';

const ATTEMPTS = 4;
const DELAYS_MS = [5_000, 10_000, 20_000];

function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
  console.log(`[migrate] prisma migrate deploy (attempt ${attempt}/${ATTEMPTS})`);
  const result = spawnSync('npx', ['prisma', 'migrate', 'deploy'], {
    stdio: 'inherit',
    shell: true,
  });

  if (result.status === 0) {
    process.exit(0);
  }

  if (attempt === ATTEMPTS) {
    console.error('[migrate] gave up after repeated failures');
    process.exit(result.status ?? 1);
  }

  console.warn(`[migrate] attempt ${attempt} failed; retrying in ${DELAYS_MS[attempt - 1] / 1000}s`);
  sleep(DELAYS_MS[attempt - 1]);
}