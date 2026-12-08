import { config } from 'dotenv';
import { resolve } from 'node:path';

config({ path: resolve(process.cwd(), 'apps/api-gateway/.env') });

import { startHttpService } from '@app/common/bootstrap/http-app.js';

const { ApiGatewayModule } = await import('./api-gateway.module.js');

void startHttpService(ApiGatewayModule, { port: 3000 });
