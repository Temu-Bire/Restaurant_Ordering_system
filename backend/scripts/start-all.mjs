import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const backendRoot = join(__dirname, '..');
const repoRoot = join(backendRoot, '..');
const frontendRoot = join(repoRoot, 'frontend');

const SERVICES = [
  { key: 'gateway', project: 'api-gateway', port: 3000 },
  { key: 'identity', project: 'identity-service', port: 3011 },
  { key: 'catalog', project: 'catalog-service', port: 3012 },
  { key: 'inventory', project: 'inventory-service', port: 3013 },
  { key: 'order', project: 'order-service', port: 3014 },
  { key: 'payment', project: 'payment-service', port: 3015 },
  { key: 'kitchen', project: 'kitchen-service', port: 3016 },
  { key: 'workforce', project: 'workforce-service', port: 3017 },
  { key: 'engagement', project: 'engagement-service', port: 3018 },
  { key: 'notification', project: 'notification-service', port: 3019 },
  { key: 'reporting', project: 'reporting-service', port: 3020 },
];

const args = process.argv.slice(2);
const devMode = args.includes('--dev');
const skipInfra = args.includes('--skip-infra');
const skipFrontend = args.includes('--skip-frontend');
const onlyArg = args.find((arg) => arg.startsWith('--only='));
const only = onlyArg ? onlyArg.slice('--only='.length).split(',').map((v) => v.trim()).filter(Boolean) : null;

const selected = SERVICES.filter((s) => !only || only.includes(s.key) || only.includes(s.project));
const includeFrontend = !skipFrontend && (!only || only.includes('frontend'));

if (selected.length === 0 && !includeFrontend) {
  console.error(`No matching services for --only=${onlyArg.slice('--only='.length)}`);
  console.error(`Known keys: ${SERVICES.map((s) => s.key).join(', ')}, frontend`);
  process.exit(1);
}

const children = new Set();
let shuttingDown = false;

function killTree(child) {
  if (!child.pid || child.killed) return;
  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    child.kill('SIGTERM');
  }
}

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log('\nStopping all services...');
  for (const child of children) killTree(child);
  setTimeout(() => process.exit(code), 500);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

function prefixStream(stream, label, target) {
  let buffer = '';
  stream.on('data', (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) target.write(`[${label.padEnd(12)}] ${line}\n`);
  });
  stream.on('end', () => {
    if (buffer) target.write(`[${label.padEnd(12)}] ${buffer}\n`);
  });
}

function spawnPrefixed(label, command, cmdArgs, options = {}) {
  const child = spawn(command, cmdArgs, {
    cwd: options.cwd ?? backendRoot,
    env: { ...process.env, ...(options.env ?? {}) },
    shell: options.shell ?? false,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.add(child);
  prefixStream(child.stdout, label, process.stdout);
  prefixStream(child.stderr, label, process.stderr);
  child.on('error', (err) => console.error(`[${label}] Failed to start: ${err.message}`));
  child.on('close', (code) => {
    children.delete(child);
    if (!shuttingDown && code !== null && code !== 0) {
      console.error(`[${label}] Exited with code ${code}`);
    }
    if (!shuttingDown && children.size === 0) shutdown(code ?? 0);
  });
  return child;
}

function runToCompletion(command, cmdArgs, options = {}) {
  return new Promise((resolve) => {
    const child = spawn(command, cmdArgs, {
      cwd: options.cwd ?? backendRoot,
      env: { ...process.env, ...(options.env ?? {}) },
      shell: options.shell ?? false,
      stdio: 'inherit',
    });
    child.on('error', (err) => {
      console.error(`Failed to run ${command}: ${err.message}`);
      resolve(1);
    });
    child.on('close', (code) => resolve(code ?? 1));
  });
}

async function startInfra() {
  console.log('Starting infrastructure (PostgreSQL, RabbitMQ, Redis)...');
  const code = await runToCompletion('docker', ['compose', '-f', 'docker-compose.infra.yml', 'up', '-d']);
  if (code !== 0) {
    console.warn('Docker infrastructure could not be started. Continuing anyway.');
    console.warn('Make sure Docker Desktop is running, or start infra manually with:');
    console.warn('  cd backend && docker compose -f docker-compose.infra.yml up -d');
    console.warn('Re-run with --skip-infra to silence this.');
  }
}

async function buildAll(services) {
  for (const service of services) {
    console.log(`Building ${service.project}...`);
    const code = await runToCompletion('node', ['scripts/build-service.mjs', service.project]);
    if (code !== 0) {
      console.error(`Build failed for ${service.project} (exit code ${code}). Aborting.`);
      process.exit(code);
    }
  }
}

console.log('Restaurant Ordering System');
console.log(`Mode: ${devMode ? 'development (hot reload per service)' : 'compiled (build all, then run)'}`);
for (const service of selected) console.log(`  ${service.key.padEnd(12)} http://localhost:${service.port}`);
if (includeFrontend) console.log(`  ${'frontend'.padEnd(12)} http://localhost:5173`);
console.log('');

if (!skipInfra && !only) await startInfra();

if (!devMode && selected.length > 0) await buildAll(selected);

for (const service of selected) {
  const mainFile = join(backendRoot, '.run', service.project, 'apps', service.project, 'src', 'main.js');
  if (devMode) {
    spawnPrefixed(service.key, 'node', ['scripts/dev-service.mjs', service.key], { cwd: backendRoot });
  } else {
    spawnPrefixed(service.key, 'node', [mainFile], { cwd: backendRoot });
  }
}

if (includeFrontend) {
  spawnPrefixed('frontend', 'npm', ['run', 'dev'], { cwd: frontendRoot, shell: true });
}

console.log('All services starting. Press Ctrl+C to stop everything.');
