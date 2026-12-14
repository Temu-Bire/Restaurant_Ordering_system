import type { INestApplication, Type } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'node:path';

export interface HttpAppOptions {
  globalPrefix?: string;
  corsOrigins?: string[];
  serveUploads?: boolean;
}

const DEV_CORS_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
];

export function resolveCorsOrigins(): string[] {
  const raw = process.env.CORS_ORIGINS ?? process.env.FRONTEND_URL;
  const origins = raw
    ?.split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  if (process.env.NODE_ENV === 'production') {
    return origins?.length ? origins : DEV_CORS_ORIGINS;
  }

  return [...new Set([...(origins ?? []), ...DEV_CORS_ORIGINS])];
}

export function configureHttpApp(
  app: INestApplication,
  options: HttpAppOptions = {},
): void {
  app.setGlobalPrefix(options.globalPrefix ?? 'api');

  const expressApp = app as NestExpressApplication;
  if (options.serveUploads && typeof expressApp.useStaticAssets === 'function') {
    expressApp.useStaticAssets(join(process.cwd(), 'uploads'), {
      prefix: '/uploads',
    });
  }

  const origins = options.corsOrigins ?? resolveCorsOrigins();
  app.enableCors({
    origin: origins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-branch-id'],
    credentials: true,
  });
  app.getHttpAdapter().getInstance()?.disable?.('x-powered-by');
}

export async function listenHttpApp(
  app: INestApplication,
  defaultPort: number,
): Promise<number> {
  const port = Number(process.env.PORT ?? defaultPort);
  await app.listen(port);
  return port;
}

export async function startHttpService(
  module: Type<unknown>,
  options: HttpAppOptions & { port: number },
): Promise<INestApplication> {
  const app = await NestFactory.create(module, { rawBody: true });
  configureHttpApp(app, options);
  await listenHttpApp(app, options.port);
  return app;
}
