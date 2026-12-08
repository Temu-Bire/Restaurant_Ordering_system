import { config } from 'dotenv';
import { resolve } from 'node:path';

config({ path: resolve(process.cwd(), 'apps/catalog-service/.env') });

import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { HttpExceptionFilter } from '@app/common/error/http-exception.filter.js';
import { configureHttpApp, listenHttpApp } from '@app/common/bootstrap/http-app.js';

const { CatalogServiceModule } = await import('./catalog-service.module.js');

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

  configureHttpApp(app, { serveUploads: true });
  await listenHttpApp(app, 3012);
}

void bootstrap();
