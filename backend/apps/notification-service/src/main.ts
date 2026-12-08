import { config } from 'dotenv';
import { resolve } from 'node:path';

config({ path: resolve(process.cwd(), 'apps/notification-service/.env') });

import { startHttpService } from '@app/common/bootstrap/http-app.js';

const { NotificationServiceModule } = await import('./notification-service.module.js');

void startHttpService(NotificationServiceModule, { port: 3019 });
