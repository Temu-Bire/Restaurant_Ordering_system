import { NestFactory } from '@nestjs/core';
import { InventoryServiceModule } from './inventory-service.module.js';

async function bootstrap() {
  const app = await NestFactory.create(InventoryServiceModule);
  await app.listen(process.env.PORT ?? 3006);
}
await bootstrap();
