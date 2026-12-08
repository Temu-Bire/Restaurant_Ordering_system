import { config } from 'dotenv';
import { resolve } from 'node:path';

config({ path: resolve(process.cwd(), 'apps/order-service/.env') });

import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { HttpExceptionFilter } from './common/http-exception.filter.js';
import { configureHttpApp, listenHttpApp } from '@app/common/bootstrap/http-app.js';

const { OrderServiceModule } = await import('./order-service.module.js');

async function bootstrap() {
  const app = await NestFactory.create(OrderServiceModule);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());

  configureHttpApp(app, { serveUploads: true });
  await listenHttpApp(app, 3014);
}

void bootstrap();
