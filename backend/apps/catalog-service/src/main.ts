import { NestFactory } from '@nestjs/core';
import { CatalogServiceModule } from './catalog-service.module.js';

async function bootstrap() {
  const app = await NestFactory.create(CatalogServiceModule);
  await app.listen(process.env.PORT ?? 3002);
}
await bootstrap();
