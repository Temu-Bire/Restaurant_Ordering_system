import { config } from 'dotenv';
import { resolve } from 'node:path';

config({ path: resolve(process.cwd(), 'apps/kitchen-service/.env') });

import { startHttpService } from '@app/common/bootstrap/http-app.js';

const { KitchenServiceModule } = await import('./kitchen-service.module.js');

void startHttpService(KitchenServiceModule, { port: 3016 });
