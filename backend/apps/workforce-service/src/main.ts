import { NestFactory } from '@nestjs/core';
import { WorkforceServiceModule } from './workforce-service.module.js';

async function bootstrap() {
  const app = await NestFactory.create(WorkforceServiceModule);
  await app.listen(process.env.PORT ?? 3007);
}
await bootstrap();
