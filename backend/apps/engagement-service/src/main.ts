import { config } from 'dotenv';
import { resolve } from 'node:path';

config({ path: resolve(process.cwd(), 'apps/engagement-service/.env') });

import { startHttpService } from '@app/common/bootstrap/http-app.js';

const { EngagementServiceModule } = await import('./engagement-service.module.js');

void startHttpService(EngagementServiceModule, { port: 3018 });
