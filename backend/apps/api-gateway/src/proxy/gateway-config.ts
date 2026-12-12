import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import * as net from 'node:net';
import * as tls from 'node:tls';
import type * as http from 'node:http';
import { DEFAULT_SERVICE_URLS, SERVICE_ENV_KEYS, type ServiceKey } from './service-routes.js';
import {
  createGatewayProxyHandler,
  SPOOFED_IDENTITY_HEADERS,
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

  const httpServer = expressApp.getHttpServer() as http.Server;
  httpServer.on('upgrade', (req, socket, head) => {
    const url = req.url ?? '';
    if (!url.startsWith('/socket.io')) {
      socket.destroy();
      return;
    }
    let upstream: URL;
    try {
      upstream = new URL(config.services.notification);
    } catch {
      socket.destroy();
      return;
    }
    const upstreamPort = upstream.port ? Number(upstream.port) : upstream.protocol === 'https:' ? 443 : 80;
    if (upstream.protocol !== 'http:' && upstream.protocol !== 'https:') {
      socket.destroy();
      return;
    }
    const onConnect = () => {
      const lines = [`GET ${url} HTTP/${req.httpVersion}`];
      for (const [name, value] of Object.entries(req.headers)) {
        const lower = name.toLowerCase();
        if (value === undefined) continue;
        if (lower === 'host') continue;
        if (SPOOFED_IDENTITY_HEADERS.has(lower)) continue;
        lines.push(`${name}: ${Array.isArray(value) ? value.join(', ') : value}`);
      }
      lines.push(`host: ${upstream.host}`, '', '');
      proxySocket.write(lines.join('\r\n'));
      if (head && head.length > 0) proxySocket.write(head);
      proxySocket.pipe(socket);
      socket.pipe(proxySocket);
    };
    const proxySocket =
      upstream.protocol === 'https:'
        ? tls.connect({ port: upstreamPort, host: upstream.hostname, servername: upstream.hostname }, onConnect)
        : net.connect(upstreamPort, upstream.hostname, onConnect);
    proxySocket.on('error', () => socket.destroy());
    socket.on('error', () => proxySocket.destroy());
  });

  return config;
}
