import { NestFactory } from '@nestjs/core';
import { EngagementServiceModule } from './engagement-service.module.js';

async function bootstrap() {
  const app = await NestFactory.create(EngagementServiceModule);
  await app.listen(process.env.PORT ?? 3008);
}
await bootstrap();
