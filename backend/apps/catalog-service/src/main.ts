import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CatalogServiceModule } from './catalog-service.module.js';
import { HttpExceptionFilter } from '@app/common/error/http-exception.filter.js';

async function bootstrap() {
  const app = await NestFactory.create(CatalogServiceModule);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());

  const config = app.get(ConfigService);
  const port = config.get<number>('port') ?? 3002;

  await app.listen(port);
}
await bootstrap();
