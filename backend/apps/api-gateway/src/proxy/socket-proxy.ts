import type { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';
import * as net from 'node:net';
import * as tls from 'node:tls';

export interface SocketProxyRoute {
  /** Request path prefix, e.g. `/socket.io`. */
  prefix: string;
  /** Upstream origin, e.g. `http://localhost:3019`. */
  target: string;
}

interface UpgradeSocket extends net.Socket {
  _upstream?: net.Socket;
}

/**
 * Forwards WebSocket upgrade requests to the owning microservice so the
 * frontend can reach Socket.IO through the single gateway origin (FR-67).
 * Nest itself only proxies HTTP, so this runs at the raw HTTP server level.
 */
export function mountSocketProxy(
  app: INestApplication,
  routes: SocketProxyRoute[],
): void {
  const server = app.getHttpServer() as Server;

  server.on('upgrade', (req: any, socket: UpgradeSocket, head: Buffer) => {
    const requestUrl: string = req.url ?? '';
    const route = routes.find((candidate) =>
      requestUrl.startsWith(candidate.prefix),
    );

    if (!route) {
      socket.destroy();
      return;
    }

    let target: URL;
    try {
      target = new URL(route.target);
    } catch {
      socket.destroy();
      return;
    }

    const secure = target.protocol === 'https:';
    const port = Number(target.port || (secure ? 443 : 80));

    const onConnect = () => {
      const upstream = socket._upstream;
      if (!upstream) return;

      const headerLines: string[] = [];
      for (let i = 0; i < req.rawHeaders.length; i += 2) {
        headerLines.push(`${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}`);
      }

      upstream.write(
        `${req.method} ${req.url} HTTP/1.1\r\n${headerLines.join('\r\n')}\r\n\r\n`,
      );
      if (head?.length) upstream.write(head);

      upstream.pipe(socket);
      socket.pipe(upstream);
    };

    const upstream = secure
      ? tls.connect({ host: target.hostname, port, rejectUnauthorized: true }, onConnect)
      : net.connect({ host: target.hostname, port }, onConnect);

    socket._upstream = upstream;

    upstream.on('error', () => socket.destroy());
    socket.on('error', () => upstream.destroy());
    socket.on('close', () => upstream.destroy());
  });
}
