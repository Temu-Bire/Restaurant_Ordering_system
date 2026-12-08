import { config } from 'dotenv';
import { resolve } from 'node:path';

config({ path: resolve(process.cwd(), 'apps/reporting-service/.env') });

import { startHttpService } from '@app/common/bootstrap/http-app.js';

const { ReportingServiceModule } = await import('./reporting-service.module.js');

void startHttpService(ReportingServiceModule, { port: 3020 });
