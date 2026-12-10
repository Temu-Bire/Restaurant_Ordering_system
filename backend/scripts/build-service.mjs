import { transformFile } from '@swc/core';
import { mkdirSync, readdirSync, writeFileSync, cpSync, existsSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const service = process.argv[2];
if (!service) {
  console.error('usage: node scripts/build-service.mjs <service-name>');
  process.exit(1);
}

const root = process.cwd();
const outRoot = join(root, '.run', service);
const inputRoots = [join('apps', service, 'src'), 'libs'];

// Map service names to their Prisma client package names
const prismaClientMap = {
  'identity-service': '@prisma/client-identity',
  'catalog-service': '@prisma/client-catalog',
  'order-service': '@prisma/client-order',
  'kitchen-service': '@prisma/client-kitchen',
  'payment-service': '@prisma/client-payment',
  'inventory-service': '@prisma/client-inventory',
  'workforce-service': '@prisma/client-workforce',
  'engagement-service': '@prisma/client-engagement',
  'notification-service': '@prisma/client-notification',
  'reporting-service': '@prisma/client-reporting',
};

function copyPrismaClient(serviceName, outDir) {
  const clientPkg = prismaClientMap[serviceName];
  if (!clientPkg) return;

  const srcDir = join(root, 'node_modules', clientPkg);
  const destDir = join(outDir, 'node_modules', clientPkg);

  if (existsSync(srcDir)) {
    cpSync(srcDir, destDir, { recursive: true });
    console.log(`Copied ${clientPkg} to .run/${serviceName}/node_modules/`);
  } else {
    console.warn(`Prisma client ${clientPkg} not found at ${srcDir}`);
  }
}

const options = {
  jsc: {
    parser: { syntax: 'typescript', decorators: true, dynamicImport: true },
    transform: { legacyDecorator: true, decoratorMetadata: true },
    target: 'es2022',
    baseUrl: root,
    paths: {
      '@app/common': ['./libs/common/src/index.ts'],
      '@app/common/*': ['./libs/common/src/*'],
      '@app/contracts': ['./libs/contracts/src/index.ts'],
      '@app/contracts/*': ['./libs/contracts/src/*'],
      '@app/messaging': ['./libs/messaging/src/index.ts'],
      '@app/messaging/*': ['./libs/messaging/src/*'],
    },
  },
  module: { type: 'es6' },
  sourceMaps: true,
};

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

let compiled = 0;

for (const inputRoot of inputRoots) {
  for (const file of walk(join(root, inputRoot))) {
    if (!file.endsWith('.ts') || file.endsWith('.d.ts')) {
      continue;
    }

    const outFile = join(outRoot, relative(root, file)).replace(/\.ts$/, '.js');
    const result = await transformFile(file, { ...options, filename: file });
    const code = result.code.replace(
      /(["'])((?:\.{1,2}\/)+(?:libs\/)?(?:common|contracts|messaging)\/src(?:\/[^"']*?(?!\.[^/]*$))?)\1/g,
      (match, quote, path) => {
        if (path.endsWith('.js')) return match;
        return `${quote}${path}/index.js${quote}`;
      },
    );

    mkdirSync(dirname(outFile), { recursive: true });
    writeFileSync(outFile, code);
    if (result.map) {
      writeFileSync(`${outFile}.map`, result.map);
    }
    compiled += 1;
  }
}

// Copy Prisma client for this service
copyPrismaClient(service, outRoot);

console.log(`Compiled ${compiled} files for ${service} into .run/${service}`);