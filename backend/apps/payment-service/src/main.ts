import { NestFactory } from '@nestjs/core';
import { PaymentServiceModule } from './payment-service.module.js';

async function bootstrap() {
  const app = await NestFactory.create(PaymentServiceModule);
  await app.listen(process.env.PORT ?? 3005);
}
await bootstrap();
