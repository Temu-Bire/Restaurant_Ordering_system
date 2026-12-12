import * as http from 'node:http';
import * as https from 'node:https';
import { randomUUID } from 'node:crypto';
import type { JwtPayload } from '@app/contracts/roles.js';
import { resolveServiceKey, type ServiceKey } from './service-routes.js';
import { extractBearerToken, JwtVerificationError, verifyHs256Jwt } from './jwt-verify.js';
import { evaluateBranchAccess } from './branch-access.js';
import { FixedWindowRateLimiter } from './rate-limiter.js';
import { isAuthEndpoint, isPublicRoute } from './public-routes.js';
import { probeUpstreams } from './health-check.js';

export interface GatewayProxyConfig {
  services: Record<ServiceKey, string>;
  jwtSecret?: string;
  jwtIssuer?: string;
  jwtAudience?: string;
  timeoutMs: number;
  maxJsonBodyBytes: number;
  maxUploadBodyBytes: number;
  rateLimitWindowMs: number;
  rateLimitMax: number;
  authRateLimitMax: number;
  trustProxy: boolean;
  logger?: (line: string) => void;
}

export type GatewayNext = () => void;

const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-connection',
  'proxy-authorization',
  'proxy-authenticate',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

export const SPOOFED_IDENTITY_HEADERS = new Set([
  'x-user-id',
  'x-user-role',
  'x-role',
  'x-global-role',
  'x-authenticated-user-id',
  'x-authenticated-role',
  'x-authenticated-global-role',
  'x-internal-user-id',
  'x-internal-role',
  'x-service-identity',
]);

const UPLOAD_SERVICE_BY_PATH_PREFIX: Array<{ prefix: string; service: ServiceKey }> = [
  { prefix: '/uploads/menu/', service: 'catalog' },
  { prefix: '/uploads/avatars/', service: 'identity' },
  { prefix: '/uploads/', service: 'identity' },
];

function validCorrelationId(value: string | string[] | undefined): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 128) return undefined;
  if (!/^[A-Za-z0-9._-]+$/.test(trimmed)) return undefined;
  return trimmed;
}

function setSecurityHeaders(
  res: http.ServerResponse,
  hasAuthorization: boolean,
): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (hasAuthorization) {
    res.setHeader('Cache-Control', 'no-store');
  }
}

function sendJsonError(
  res: http.ServerResponse,
  status: number,
  message: string,
  correlationId: string,
  extraHeaders: Record<string, string> = {},
): void {
  if (res.headersSent) {
    res.destroy();
    return;
  }
  setSecurityHeaders(res, true);
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('x-correlation-id', correlationId);
  for (const [name, value] of Object.entries(extraHeaders)) {
    res.setHeader(name, value);
  }
  res.writeHead(status);
  res.end(JSON.stringify({ statusCode: status, message, correlationId }));
}

export function createGatewayProxyHandler(config: GatewayProxyConfig) {
  const log = config.logger ?? ((line: string) => console.log(line));
  const limiter = new FixedWindowRateLimiter(config.rateLimitWindowMs);

  return async (
    req: http.IncomingMessage,
    res: http.ServerResponse,
    next: GatewayNext,
  ): Promise<void> => {
    const startedAt = Date.now();
    const method = req.method ?? 'GET';
    const rawUrl = req.url ?? '/';
    const queryIndex = rawUrl.indexOf('?');
    const pathname = queryIndex >= 0 ? rawUrl.slice(0, queryIndex) : rawUrl;
    const queryString = queryIndex >= 0 ? rawUrl.slice(queryIndex) : '';
    const correlationId = validCorrelationId(req.headers['x-correlation-id']) ?? randomUUID();

    if (method === 'GET' && pathname === '/health') {
      const services = await probeUpstreams(config.services);
      setSecurityHeaders(res, false);
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('x-correlation-id', correlationId);
      res.writeHead(200);
      res.end(JSON.stringify({ status: 'ok', timestamp: new Date().toISOString(), services, correlationId }));
      return;
    }

    const isUploadPath = UPLOAD_SERVICE_BY_PATH_PREFIX.some((entry) =>
      pathname.startsWith(entry.prefix),
    );
    const isSocketPath = pathname === '/socket.io' || pathname.startsWith('/socket.io/');
    const isApiPath = pathname === '/api' || pathname.startsWith('/api/');

    if (!isApiPath && !isUploadPath && !isSocketPath) {
      next();
      return;
    }

    if (isApiPath && (pathname === '/api' || pathname === '/api/health')) {
      next();
      return;
    }

    const remoteAddress = req.socket.remoteAddress ?? 'unknown';
    const forwardedFor = req.headers['x-forwarded-for'];
    const clientIp =
      config.trustProxy && typeof forwardedFor === 'string' && forwardedFor.length > 0
        ? forwardedFor.split(',')[0].trim()
        : remoteAddress;

    const isAuthRateLimited = isApiPath && isAuthEndpoint(pathname.slice('/api'.length));
    const rateLimit = isSocketPath
      ? { allowed: true, remaining: config.rateLimitMax, retryAfterSec: 0 }
      : limiter.take(
          isAuthRateLimited ? `auth:${clientIp}` : `global:${clientIp}`,
          isAuthRateLimited ? config.authRateLimitMax : config.rateLimitMax,
        );
    if (!rateLimit.allowed) {
      log(JSON.stringify({ event: 'gateway_rate_limited', correlationId, method, path: pathname, clientIp }));
      sendJsonError(res, 429, 'Too many requests', correlationId, {
        'Retry-After': String(rateLimit.retryAfterSec),
      });
      return;
    }

    let serviceKey: ServiceKey | undefined;
    let routePath: string;
    let upstreamPath: string;

    if (isSocketPath) {
      serviceKey = 'notification';
      routePath = pathname;
      upstreamPath = pathname;
    } else if (isUploadPath) {
      serviceKey = UPLOAD_SERVICE_BY_PATH_PREFIX.find((entry) =>
        pathname.startsWith(entry.prefix),
      )?.service;
      routePath = pathname;
      upstreamPath = pathname;
    } else {
      const pathWithoutPrefix = pathname.slice('/api'.length);
      serviceKey = resolveServiceKey(pathWithoutPrefix);
      routePath = pathWithoutPrefix;
      upstreamPath = pathname;
    }

    if (!serviceKey) {
      sendJsonError(res, 404, 'Not found', correlationId);
      return;
    }

    const service = serviceKey;
    const publicRoute = isApiPath ? isPublicRoute(method, routePath) : true;
    const authorization = req.headers.authorization;
    let payload: JwtPayload | null = null;

    if (!publicRoute) {
      if (!config.jwtSecret) {
        sendJsonError(res, 503, 'Authentication is not configured', correlationId);
        return;
      }
      const token = extractBearerToken(authorization);
      if (!token) {
        sendJsonError(res, 401, 'Missing or invalid token', correlationId);
        return;
      }
      try {
        payload = verifyHs256Jwt(token, config.jwtSecret, {
          issuer: config.jwtIssuer,
          audience: config.jwtAudience,
        });
      } catch (err) {
        if (err instanceof JwtVerificationError) {
          sendJsonError(res, 401, 'Missing or invalid token', correlationId);
          return;
        }
        throw err;
      }

      const requestedBranchId = req.headers['x-branch-id'];
      const branchId = typeof requestedBranchId === 'string' ? requestedBranchId : undefined;
      const decision = evaluateBranchAccess(payload, branchId);
      if (!decision.allowed) {
        log(JSON.stringify({
          event: 'gateway_branch_denied',
          correlationId,
          method,
          service,
          userId: payload.sub,
          reason: decision.reason,
        }));
        sendJsonError(res, 403, 'Forbidden', correlationId);
        return;
      }
    } else if (config.jwtSecret) {
      const token = extractBearerToken(authorization);
      if (token) {
        try {
          payload = verifyHs256Jwt(token, config.jwtSecret, {
            issuer: config.jwtIssuer,
            audience: config.jwtAudience,
          });
        } catch {
          payload = null;
        }
      }
    }

    const contentType = String(req.headers['content-type'] ?? '');
    const isMultipart = contentType.toLowerCase().includes('multipart/form-data');
    const maxBodyBytes = isMultipart ? config.maxUploadBodyBytes : config.maxJsonBodyBytes;
    const declaredLength = Number(req.headers['content-length'] ?? NaN);
    if (Number.isFinite(declaredLength) && declaredLength > maxBodyBytes) {
      sendJsonError(res, 413, 'Payload too large', correlationId);
      return;
    }

    let upstreamBase: URL;
    try {
      upstreamBase = new URL(config.services[service]);
    } catch {
      sendJsonError(res, 502, 'Bad gateway', correlationId);
      return;
    }

    const upstreamHeaders: Record<string, string | string[]> = {};
    for (const [name, value] of Object.entries(req.headers)) {
      const lower = name.toLowerCase();
      if (HOP_BY_HOP_HEADERS.has(lower) || SPOOFED_IDENTITY_HEADERS.has(lower)) continue;
      if (lower === 'host' || lower === 'content-length') continue;
      if (value === undefined) continue;
      upstreamHeaders[lower] = value;
    }
    upstreamHeaders['host'] = upstreamBase.host;
    upstreamHeaders['x-correlation-id'] = correlationId;
    upstreamHeaders['x-forwarded-proto'] = (req.socket as { encrypted?: boolean }).encrypted
      ? 'https'
      : 'http';
    upstreamHeaders['x-forwarded-for'] =
      typeof forwardedFor === 'string' && forwardedFor.length > 0
        ? `${forwardedFor}, ${clientIp}`
        : clientIp;
    if (req.headers['content-length'] !== undefined) {
      upstreamHeaders['content-length'] = req.headers['content-length'];
    }

    const isHttps = upstreamBase.protocol === 'https:';
    const transport = isHttps ? https : http;
    let timedOut = false;
    let bodyTooLarge = false;
    let receivedBytes = 0;

    const upstreamReq = transport.request(
      {
        hostname: upstreamBase.hostname,
        port: upstreamBase.port || (isHttps ? 443 : 80),
        path: `${upstreamPath}${queryString}`,
        method,
        headers: upstreamHeaders,
        timeout: config.timeoutMs,
      },
      (upstreamRes) => {
        const responseHeaders: Record<string, string | string[]> = {};
        for (const [name, value] of Object.entries(upstreamRes.headers)) {
          const lower = name.toLowerCase();
          if (HOP_BY_HOP_HEADERS.has(lower)) continue;
          if (lower === 'server' || lower === 'x-powered-by') continue;
          if (value === undefined) continue;
          responseHeaders[lower] = value;
        }
        setSecurityHeaders(res, Boolean(authorization));
        res.setHeader('x-correlation-id', correlationId);
        res.setHeader('x-ratelimit-remaining', String(rateLimit.remaining));
        res.writeHead(upstreamRes.statusCode ?? 502, responseHeaders);
        upstreamRes.pipe(res);
        upstreamRes.on('end', () => {
          log(JSON.stringify({
            event: 'gateway_request',
            correlationId,
            method,
            service,
            route: routePath.split('/')[1] ?? routePath,
            status: upstreamRes.statusCode ?? 502,
            durationMs: Date.now() - startedAt,
            userId: payload?.sub ?? null,
          }));
        });
        upstreamRes.on('error', () => res.destroy());
      },
    );

    upstreamReq.setTimeout(config.timeoutMs, () => {
      timedOut = true;
      upstreamReq.destroy(new Error('Upstream timeout'));
    });

    upstreamReq.on('error', () => {
      if (bodyTooLarge) return;
      if (!res.headersSent) {
        sendJsonError(res, timedOut ? 504 : 502, timedOut ? 'Gateway timeout' : 'Bad gateway', correlationId);
      } else {
        res.destroy();
      }
    });

    req.on('data', (chunk: Buffer) => {
      receivedBytes += chunk.length;
      if (receivedBytes > maxBodyBytes && !bodyTooLarge) {
        bodyTooLarge = true;
        upstreamReq.destroy();
        sendJsonError(res, 413, 'Payload too large', correlationId);
      }
    });
    req.on('error', () => upstreamReq.destroy());
    res.on('close', () => upstreamReq.destroy());

    req.pipe(upstreamReq);
  };
}
