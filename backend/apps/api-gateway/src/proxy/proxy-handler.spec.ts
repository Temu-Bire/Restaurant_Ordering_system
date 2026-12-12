import * as http from 'node:http';
import { createHmac } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { createGatewayProxyHandler, type GatewayProxyConfig } from './proxy-handler.js';
import type { ServiceKey } from './service-routes.js';

const SECRET = 'proxy-test-secret';
const BRANCH_A = '11111111-1111-4111-8111-111111111111';
const BRANCH_B = '22222222-2222-4222-8222-222222222222';

function signToken(overrides: Record<string, unknown> = {}): string {
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const signingInput = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({
    sub: 'user-1',
    email: 'cashier@example.com',
    globalRole: 'CASHIER',
    branchMemberships: [{ branchId: BRANCH_A, role: 'CASHIER', isDefault: true }],
    iat: now,
    exp: now + 3600,
    ...overrides,
  })}`;
  const signature = createHmac('sha256', SECRET).update(signingInput).digest('base64url');
  return `${signingInput}.${signature}`;
}

interface SeenRequest {
  method: string;
  url: string;
  headers: http.IncomingHttpHeaders;
  body: string;
}

function createEchoUpstream(delayMs = 0): { server: http.Server; seen: SeenRequest[] } {
  const seen: SeenRequest[] = [];
  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const body = Buffer.concat(chunks).toString('utf8');
      seen.push({ method: req.method ?? '', url: req.url ?? '', headers: req.headers, body });
      const respond = () => {
        res.setHeader('content-type', 'application/json');
        res.setHeader('server', 'stub-internal');
        res.writeHead(200);
        res.end(JSON.stringify({ method: req.method, url: req.url, body }));
      };
      if (delayMs > 0) setTimeout(respond, delayMs);
      else respond();
    });
  });
  return { server, seen };
}

async function listen(server: http.Server): Promise<string> {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as AddressInfo;
  return `http://127.0.0.1:${address.port}`;
}

function baseConfig(upstreamUrl: string, overrides: Partial<GatewayProxyConfig> = {}): GatewayProxyConfig {
  const services = {} as Record<ServiceKey, string>;
  (Object.keys({
    identity: 1, catalog: 1, inventory: 1, order: 1, payment: 1,
    kitchen: 1, workforce: 1, engagement: 1, notification: 1, reporting: 1,
  }) as ServiceKey[]).forEach((key) => { services[key] = upstreamUrl; });
  return {
    services,
    jwtSecret: SECRET,
    timeoutMs: 2000,
    maxJsonBodyBytes: 1024 * 1024,
    maxUploadBodyBytes: 10 * 1024 * 1024,
    rateLimitWindowMs: 60000,
    rateLimitMax: 1000,
    authRateLimitMax: 1000,
    trustProxy: false,
    logger: () => undefined,
    ...overrides,
  };
}

async function startGateway(config: GatewayProxyConfig): Promise<{ server: http.Server; url: string }> {
  const handler = createGatewayProxyHandler(config);
  const server = http.createServer((req, res) => {
    void handler(req, res, () => {
      res.writeHead(404, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ message: 'fallthrough' }));
    });
  });
  const url = await listen(server);
  return { server, url };
}

describe('gateway proxy handler', () => {
  let upstream: ReturnType<typeof createEchoUpstream>;
  let upstreamUrl: string;
  let gateway: Awaited<ReturnType<typeof startGateway>>;

  beforeAll(async () => {
    upstream = createEchoUpstream();
    upstreamUrl = await listen(upstream.server);
    gateway = await startGateway(baseConfig(upstreamUrl));
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => gateway.server.close(() => resolve()));
    await new Promise<void>((resolve) => upstream.server.close(() => resolve()));
  });

  beforeEach(() => {
    upstream.seen.length = 0;
  });

  it('proxies public routes without a token, preserving query string and correlation id', async () => {
    const res = await fetch(`${gateway.url}/api/menu?take=2`, {
      headers: { 'x-correlation-id': 'corr-123', 'x-role': 'SUPER_ADMIN', 'x-user-id': 'fake-id' },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('x-correlation-id')).toBe('corr-123');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(upstream.seen).toHaveLength(1);
    expect(upstream.seen[0].url).toBe('/api/menu?take=2');
    expect(upstream.seen[0].headers['x-correlation-id']).toBe('corr-123');
    expect(upstream.seen[0].headers['x-role']).toBeUndefined();
    expect(upstream.seen[0].headers['x-user-id']).toBeUndefined();
  });

  it('rejects protected routes without a token and never reaches upstream', async () => {
    const res = await fetch(`${gateway.url}/api/orders`);
    expect(res.status).toBe(401);
    expect(upstream.seen).toHaveLength(0);
  });

  it('rejects expired tokens on protected routes', async () => {
    const now = Math.floor(Date.now() / 1000);
    const res = await fetch(`${gateway.url}/api/orders`, {
      headers: { authorization: `Bearer ${signToken({ exp: now - 60 })}` },
    });
    expect(res.status).toBe(401);
    expect(upstream.seen).toHaveLength(0);
  });

  it('proxies protected routes with a valid token and strips spoofed identity headers', async () => {
    const res = await fetch(`${gateway.url}/api/orders`, {
      headers: {
        authorization: `Bearer ${signToken()}`,
        'x-branch-id': BRANCH_A,
        'x-role': 'SUPER_ADMIN',
        'x-user-id': 'someone-else',
      },
    });
    expect(res.status).toBe(200);
    expect(upstream.seen).toHaveLength(1);
    expect(upstream.seen[0].headers['x-role']).toBeUndefined();
    expect(upstream.seen[0].headers['x-user-id']).toBeUndefined();
    expect(upstream.seen[0].headers['x-branch-id']).toBe(BRANCH_A);
    expect(upstream.seen[0].headers.authorization).toContain('Bearer ');
  });

  it('denies cross-branch access for a branch member', async () => {
    const res = await fetch(`${gateway.url}/api/orders`, {
      headers: { authorization: `Bearer ${signToken()}`, 'x-branch-id': BRANCH_B },
    });
    expect(res.status).toBe(403);
    expect(upstream.seen).toHaveLength(0);
  });

  it('forwards JSON request bodies unchanged', async () => {
    const res = await fetch(`${gateway.url}/api/orders`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${signToken()}`,
        'x-branch-id': BRANCH_A,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ items: [{ foodId: 'f1', quantity: 2 }] }),
    });
    expect(res.status).toBe(200);
    const echoed = JSON.parse(upstream.seen[0].body) as { items: Array<{ quantity: number }> };
    expect(echoed.items[0].quantity).toBe(2);
  });

  it('forwards multipart upload bodies unchanged', async () => {
    const boundary = '----gatewaytestboundary';
    const payload = `--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="dish.png"\r\nContent-Type: image/png\r\n\r\nPNGDATA\r\n--${boundary}--\r\n`;
    const res = await fetch(`${gateway.url}/api/menu/food-1/image`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${signToken()}`,
        'content-type': `multipart/form-data; boundary=${boundary}`,
      },
      body: payload,
    });
    expect(res.status).toBe(200);
    expect(upstream.seen[0].body).toContain('PNGDATA');
    expect(upstream.seen[0].headers['content-type']).toContain('multipart/form-data');
  });

  it('returns 404 for unknown paths', async () => {
    const res = await fetch(`${gateway.url}/api/bogus/thing`, {
      headers: { authorization: `Bearer ${signToken()}` },
    });
    expect(res.status).toBe(404);
  });

  it('returns sanitized 502 when the upstream is unavailable', async () => {
    const down = await startGateway(
      baseConfig(upstreamUrl, {
        services: { ...baseConfig(upstreamUrl).services, notification: 'http://127.0.0.1:59998' },
      }),
    );
    try {
      const res = await fetch(`${down.url}/api/notifications`, {
        headers: { authorization: `Bearer ${signToken()}` },
      });
      expect(res.status).toBe(502);
      const text = await res.text();
      expect(text).not.toContain('59998');
      expect(text).not.toContain('127.0.0.1');
    } finally {
      await new Promise<void>((resolve) => down.server.close(() => resolve()));
    }
  });

  it('returns 504 when the upstream times out', async () => {
    const slow = createEchoUpstream(800);
    const slowUrl = await listen(slow.server);
    const gw = await startGateway(
      baseConfig(slowUrl, {
        services: { ...baseConfig(slowUrl).services, reporting: slowUrl },
        timeoutMs: 150,
      }),
    );
    try {
      const res = await fetch(`${gw.url}/api/reports/overview`, {
        headers: { authorization: `Bearer ${signToken()}` },
      });
      expect(res.status).toBe(504);
    } finally {
      await new Promise<void>((resolve) => gw.server.close(() => resolve()));
      await new Promise<void>((resolve) => slow.server.close(() => resolve()));
    }
  });

  it('rate-limits auth endpoints per IP', async () => {
    const limited = await startGateway(
      baseConfig(upstreamUrl, { authRateLimitMax: 2, rateLimitMax: 1000 }),
    );
    try {
      const attempt = () =>
        fetch(`${limited.url}/api/auth/login`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email: 'a@b.c', password: 'x' }),
        });
      expect((await attempt()).status).toBe(200);
      expect((await attempt()).status).toBe(200);
      const blocked = await attempt();
      expect(blocked.status).toBe(429);
      expect(blocked.headers.get('retry-after')).toBeTruthy();
    } finally {
      await new Promise<void>((resolve) => limited.server.close(() => resolve()));
    }
  });

  it('passes through non-API paths to next()', async () => {
    const res = await fetch(`${gateway.url}/some-page`);
    expect(res.status).toBe(404);
    const text = await res.text();
    expect(text).toContain('fallthrough');
  });

  it('forwards socket.io polling requests to the notification service without a bearer token', async () => {
    const res = await fetch(`${gateway.url}/socket.io/?EIO=4&transport=polling&t=abc`);
    expect(res.status).toBe(200);
    expect(upstream.seen).toHaveLength(1);
    expect(upstream.seen[0].url).toBe('/socket.io/?EIO=4&transport=polling&t=abc');
  });
});
