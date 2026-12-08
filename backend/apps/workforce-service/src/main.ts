import { config } from 'dotenv';
import { resolve } from 'node:path';

config({ path: resolve(process.cwd(), 'apps/workforce-service/.env') });

import { startHttpService } from '@app/common/bootstrap/http-app.js';

const { WorkforceServiceModule } = await import('./workforce-service.module.js');

void startHttpService(WorkforceServiceModule, { port: 3017 });
