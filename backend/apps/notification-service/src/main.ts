import { config } from 'dotenv';
import { resolve } from 'node:path';

config({ path: resolve(process.cwd(), 'apps/notification-service/.env') });

import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { HttpExceptionFilter } from '@app/common/error/http-exception.filter.js';
import { CorrelationIdInterceptor } from '@app/common/correlation/correlation-id.interceptor.js';
import { configureHttpApp, listenHttpApp } from '@app/common/bootstrap/http-app.js';

const { NotificationServiceModule } = await import(
  './notification-service.module.js'
);

async function bootstrap() {
  const app = await NestFactory.create(NotificationServiceModule);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new CorrelationIdInterceptor());

  configureHttpApp(app);
  await listenHttpApp(app, 3019);
}

void bootstrap();
