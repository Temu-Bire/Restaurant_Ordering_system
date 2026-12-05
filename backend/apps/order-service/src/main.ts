import { NestFactory } from '@nestjs/core';
import { OrderServiceModule } from './order-service.module.js';

async function bootstrap() {
  const app = await NestFactory.create(OrderServiceModule);
  await app.listen(process.env.PORT ?? 3003);
}
await bootstrap();
