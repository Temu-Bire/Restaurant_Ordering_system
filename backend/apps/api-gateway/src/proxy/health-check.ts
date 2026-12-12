import * as http from 'node:http';
import * as https from 'node:https';
import type { ServiceKey } from './service-routes.js';

export type UpstreamHealth = Record<ServiceKey, 'up' | 'down'>;

function probeService(baseUrl: string, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value: boolean) => {
      if (!settled) {
        settled = true;
        resolve(value);
      }
    };
    try {
      const url = new URL(baseUrl);
      const lib = url.protocol === 'https:' ? https : http;
      const req = lib.request(
        {
          hostname: url.hostname,
          port: url.port,
          path: '/api',
          method: 'GET',
          timeout: timeoutMs,
          headers: { accept: 'application/json' },
        },
        (res) => {
          res.resume();
          done(res.statusCode !== undefined && res.statusCode < 500);
        },
      );
      req.setTimeout(timeoutMs, () => {
        req.destroy();
        done(false);
      });
      req.on('error', () => done(false));
      req.end();
    } catch {
      done(false);
    }
  });
}

export async function probeUpstreams(
  services: Record<ServiceKey, string>,
  timeoutMs = 2000,
): Promise<UpstreamHealth> {
  const entries = await Promise.all(
    (Object.entries(services) as Array<[ServiceKey, string]>).map(async ([key, url]) => {
      const up = await probeService(url, timeoutMs);
      return [key, up ? 'up' : 'down'] as const;
    }),
  );
  return Object.fromEntries(entries) as UpstreamHealth;
}
