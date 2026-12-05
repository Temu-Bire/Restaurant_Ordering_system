import { NestFactory } from '@nestjs/core';
import { NotificationServiceModule } from './notification-service.module.js';

async function bootstrap() {
  const app = await NestFactory.create(NotificationServiceModule);
  await app.listen(process.env.PORT ?? 3009);
}
await bootstrap();
