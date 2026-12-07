import { transformFile } from '@swc/core';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const service = process.argv[2];
if (!service) {
  console.error('usage: node scripts/build-service.mjs <service-name>');
  process.exit(1);
}

const root = process.cwd();
const outRoot = join(root, '.run', service);
const inputRoots = [join('apps', service, 'src'), 'libs'];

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
      /(["'])(\.{1,2}\/(?:[^"']*\/)?src)\1/g,
      '$1$2/index.js$1',
    );

    mkdirSync(dirname(outFile), { recursive: true });
    writeFileSync(outFile, code);
    if (result.map) {
      writeFileSync(`${outFile}.map`, result.map);
    }
    compiled += 1;
  }
}

console.log(`Compiled ${compiled} files for ${service} into .run/${service}`);
