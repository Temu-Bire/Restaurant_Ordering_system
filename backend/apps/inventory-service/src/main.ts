import { config } from 'dotenv';
import { resolve } from 'node:path';

config({ path: resolve(process.cwd(), 'apps/inventory-service/.env') });

import { startHttpService } from '@app/common/bootstrap/http-app.js';

const { InventoryServiceModule } = await import('./inventory-service.module.js');

void startHttpService(InventoryServiceModule, { port: 3013 });
