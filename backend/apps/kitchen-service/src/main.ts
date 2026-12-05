import { NestFactory } from '@nestjs/core';
import { KitchenServiceModule } from './kitchen-service.module.js';

async function bootstrap() {
  const app = await NestFactory.create(KitchenServiceModule);
  await app.listen(process.env.PORT ?? 3004);
}
await bootstrap();
