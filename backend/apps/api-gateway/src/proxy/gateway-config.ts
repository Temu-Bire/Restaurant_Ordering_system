import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DEFAULT_SERVICE_URLS, SERVICE_ENV_KEYS, type ServiceKey } from './service-routes.js';
import {
  createGatewayProxyHandler,
  type GatewayProxyConfig,
} from './proxy-handler.js';

function parsePositiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

function normalizeBaseUrl(value: string): string {
  return value.replace(/\/+$/, '').replace(/\/api$/, '');
}

export function loadGatewayConfig(
  env: NodeJS.ProcessEnv = process.env,
): GatewayProxyConfig {
  const services = {} as Record<ServiceKey, string>;
  for (const key of Object.keys(SERVICE_ENV_KEYS) as ServiceKey[]) {
    const configured = env[SERVICE_ENV_KEYS[key]];
    services[key] = normalizeBaseUrl(configured && configured.trim().length > 0 ? configured : DEFAULT_SERVICE_URLS[key]);
  }

  return {
    services,
    jwtSecret: env.JWT_SECRET && env.JWT_SECRET.length > 0 ? env.JWT_SECRET : undefined,
    jwtIssuer: env.JWT_ISSUER && env.JWT_ISSUER.length > 0 ? env.JWT_ISSUER : undefined,
    jwtAudience: env.JWT_AUDIENCE && env.JWT_AUDIENCE.length > 0 ? env.JWT_AUDIENCE : undefined,
    timeoutMs: parsePositiveInt(env.GATEWAY_TIMEOUT_MS, 30000),
    maxJsonBodyBytes: parsePositiveInt(env.GATEWAY_MAX_JSON_BODY_BYTES, 1024 * 1024),
    maxUploadBodyBytes: parsePositiveInt(env.GATEWAY_MAX_UPLOAD_BODY_BYTES, 10 * 1024 * 1024),
    rateLimitWindowMs: parsePositiveInt(env.GATEWAY_RATE_LIMIT_WINDOW_MS, 60000),
    rateLimitMax: parsePositiveInt(env.GATEWAY_RATE_LIMIT_MAX, 300),
    authRateLimitMax: parsePositiveInt(env.GATEWAY_AUTH_RATE_LIMIT_MAX, 20),
    trustProxy: env.GATEWAY_TRUST_PROXY === 'true',
  };
}

export function mountGatewayProxy(
  app: INestApplication,
  config: GatewayProxyConfig = loadGatewayConfig(),
): GatewayProxyConfig {
  const expressApp = app as NestExpressApplication;
  const handler = createGatewayProxyHandler(config);
  expressApp.use(
    (req: Parameters<typeof handler>[0], res: Parameters<typeof handler>[1], next: () => void) => {
      void handler(req, res, next);
    },
  );

  return config;
}
