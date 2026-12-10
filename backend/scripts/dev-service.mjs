import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = join(__dirname, '..');

const service = process.argv[2];
if (!service) {
  console.error('Usage: node scripts/dev-service.mjs <service-name>');
  process.exit(1);
}

const serviceMap = {
  'identity': 'identity-service',
  'catalog': 'catalog-service',
  'inventory': 'inventory-service',
  'order': 'order-service',
  'payment': 'payment-service',
  'kitchen': 'kitchen-service',
  'workforce': 'workforce-service',
  'engagement': 'engagement-service',
  'notification': 'notification-service',
  'reporting': 'reporting-service',
  'gateway': 'api-gateway',
};

const projectName = serviceMap[service] || service;
const runDir = join(projectRoot, '.run', projectName);
const mainFile = join(runDir, 'apps', projectName, 'src', 'main.js');

console.log(`Starting ${projectName} in dev mode...`);
console.log(`Watching for changes in apps/${projectName}/src and libs/`);

// First, do initial build
const buildProc = spawn('node', ['scripts/build-service.mjs', projectName], {
  cwd: projectRoot,
  stdio: 'inherit',
  shell: true,
});

buildProc.on('close', (code) => {
  if (code !== 0) {
    console.error(`Build failed with code ${code}`);
    process.exit(code);
  }
  
  console.log('Build complete. Starting service...');
  
  // Start the service
  const serviceProc = spawn('node', [mainFile], {
    cwd: projectRoot,
    stdio: 'inherit',
    env: { ...process.env, NODE_ENV: 'development' },
  });
  
  serviceProc.on('close', (code) => {
    console.log(`Service exited with code ${code}`);
    process.exit(code);
  });
  
  // Watch for changes and rebuild
  const watchProc = spawn('npx', ['nodemon', '--watch', `apps/${projectName}/src`, '--watch', 'libs', '--ext', 'ts', '--exec', `node scripts/build-service.mjs ${projectName} && node ${mainFile}`], {
    cwd: projectRoot,
    stdio: 'inherit',
    shell: true,
  });
  
  watchProc.on('close', (code) => {
    console.log(`Watcher exited with code ${code}`);
    serviceProc.kill();
    process.exit(code);
  });
  
  // Handle shutdown
  process.on('SIGINT', () => {
    serviceProc.kill();
    watchProc.kill();
    process.exit(0);
  });
});