export default () => ({
  port: parseInt(process.env.PORT ?? '3003', 10),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  databaseUrl: process.env.DATABASE_URL,
  corsOrigins: process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS
        .split(',')
        .map((origin) => origin.trim().replace(/\/+$/, ''))
        .filter(Boolean)
    : ['http://localhost:5173'],
  jwt: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },
  appUrl: process.env.APP_URL || 'http://localhost:3003',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  rabbitmq: {
    url: process.env.RABBITMQ_URL ?? 'amqp://localhost:5672',
    exchange: 'order.events',
  },
  catalog: {
    url: process.env.CATALOG_SERVICE_URL || 'http://localhost:3012/api',
    timeoutMs: parseInt(process.env.CATALOG_SERVICE_TIMEOUT_MS ?? '2000', 10),
  },
  identity: {
    url: process.env.IDENTITY_SERVICE_URL || 'http://localhost:3011/api',
    timeoutMs: parseInt(process.env.IDENTITY_SERVICE_TIMEOUT_MS ?? '2000', 10),
  },
  // Automatic cancellation window for unconfirmed orders (minutes).
  autoCancelMinutes: parseInt(process.env.AUTO_CANCEL_MINUTES ?? '15', 10),
});
