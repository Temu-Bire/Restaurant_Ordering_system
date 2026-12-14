import { config } from 'dotenv';
import { resolve } from 'node:path';

config({ path: resolve(process.cwd(), 'apps/api-gateway/.env') });

import { NestFactory } from '@nestjs/core';
import { configureHttpApp, listenHttpApp } from '@app/common/bootstrap/http-app.js';
import { loadGatewayConfig, mountGatewayProxy } from './proxy/gateway-config.js';
import { mountSocketProxy } from './proxy/socket-proxy.js';

const { ApiGatewayModule } = await import('./api-gateway.module.js');

const app = await NestFactory.create(ApiGatewayModule);
configureHttpApp(app);
const gatewayConfig = mountGatewayProxy(app, loadGatewayConfig());
mountSocketProxy(app, [
  {
    prefix: '/socket.io',
    target: process.env.SOCKET_IO_SERVICE_URL ?? gatewayConfig.services.notification,
  },
]);
await listenHttpApp(app, 3000);
