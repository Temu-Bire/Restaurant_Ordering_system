import { config } from 'dotenv';
import { resolve } from 'node:path';

config({ path: resolve(process.cwd(), 'apps/payment-service/.env') });

import { startHttpService } from '@app/common/bootstrap/http-app.js';

const { PaymentServiceModule } = await import('./payment-service.module.js');

void startHttpService(PaymentServiceModule, { port: 3015 });
