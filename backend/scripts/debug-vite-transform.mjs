import { createServer } from 'vite';

const server = await createServer({
  configFile: false,
  resolve: { tsconfigPaths: true },
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'silent',
});

const ids = [
  '/libs/common/src/common.service.ts',
  '/libs/common/src/decorator-only.spec.ts',
  '/apps/backend/src/health/health.controller.ts',
  '/apps/api-gateway/src/decorator-probe.spec.ts',
];

for (const id of ids) {
  try {
    const result = await server.transformRequest(id);
    console.log('\n===', id, '===');
    console.log(result ? result.code.slice(0, 400) : 'NO RESULT');
  } catch (error) {
    console.log('\n===', id, 'ERROR ===');
    console.log(error);
  }
}

await server.close();
