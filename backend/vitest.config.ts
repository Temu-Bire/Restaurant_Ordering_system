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
  // Manually configure path aliases for the monorepo
  resolve: {
    alias: {
      '@app/common': path.resolve(__dirname, './libs/common/src/index.ts'),
      '@app/common/*': path.resolve(__dirname, './libs/common/src/*'),
      '@app/contracts': path.resolve(__dirname, './libs/contracts/src/index.ts'),
      '@app/contracts/*': path.resolve(__dirname, './libs/contracts/src/*'),
      '@app/messaging': path.resolve(__dirname, './libs/messaging/src/index.ts'),
      '@app/messaging/*': path.resolve(__dirname, './libs/messaging/src/*'),
    },
  },
});
