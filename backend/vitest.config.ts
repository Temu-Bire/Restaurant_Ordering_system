import { defineConfig } from 'vitest/config';
import path from 'node:path';
import swc from 'unplugin-swc';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [
    // Use SWC for TypeScript transformation with full decorator support
    swc.vite({
      tsconfigFile: path.resolve(__dirname, './tsconfig.json'),
    }),
  ],
  test: {
    globals: true,
    root: './',
    include: ['**/*.spec.ts'],
    environment: 'node',
  },
  // Manually configure path aliases for the monorepo. The .js-suffixed
  // patterns map NodeNext-style specifiers (e.g. '@app/contracts/roles.js')
  // onto the real .ts sources.
  resolve: {
    alias: [
      {
        find: /^@app\/(common|contracts|messaging)\/(.+)\.js$/,
        replacement: `${__dirname}/libs/$1/src/$2.ts`,
      },
      {
        find: /^@app\/(common|contracts|messaging)\/(.+)$/,
        replacement: `${__dirname}/libs/$1/src/$2`,
      },
      { find: '@app/common', replacement: `${__dirname}/libs/common/src/index.ts` },
      { find: '@app/contracts', replacement: `${__dirname}/libs/contracts/src/index.ts` },
      { find: '@app/messaging', replacement: `${__dirname}/libs/messaging/src/index.ts` },
    ],
  },
});
