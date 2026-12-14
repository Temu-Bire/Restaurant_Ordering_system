/**
 * Shared RabbitMQ exchange configuration helpers.
 * Keeps exchange names consistent across services.
 *
 * Each service owns one topic exchange for the events it emits:
 *   order.events, payment.events, kitchen.events, catalog.events, identity.events
 * Consumers bind their queues to the exchange(s) they need.
 */
export const OUTBOX_EXCHANGE = 'OUTBOX_EXCHANGE';

export const DEFAULT_ORDER_EVENTS_EXCHANGE = 'order.events';
export const DEFAULT_PAYMENT_EVENTS_EXCHANGE = 'payment.events';
export const DEFAULT_KITCHEN_EVENTS_EXCHANGE = 'kitchen.events';
export const DEFAULT_CATALOG_EVENTS_EXCHANGE = 'catalog.events';
export const DEFAULT_IDENTITY_EVENTS_EXCHANGE = 'identity.events';
export const DEFAULT_REPORTING_EVENTS_EXCHANGE = 'reporting.events';
export const DEFAULT_NOTIFICATION_EVENTS_EXCHANGE = 'notification.events';

export const DLQX = 'dlx';
export const DLQ = 'dlq';

function resolve(envKey: string, fallback: string, env: NodeJS.ProcessEnv): string {
  const override = env[envKey];
  return override && override.length > 0 ? override : fallback;
}

/**
 * Resolves the order events exchange, honouring the ORDER_EVENTS_EXCHANGE
 * (or RABBITMQ_EXCHANGE) override. Falls back to the default 'order.events'.
 */
export function resolveOrderEventsExchange(env: NodeJS.ProcessEnv = process.env): string {
  const legacyOverride = env.ORDER_EVENTS_EXCHANGE ?? env.RABBITMQ_EXCHANGE;
  if (legacyOverride && legacyOverride.length > 0) return legacyOverride;
  return resolve('ORDER_EVENTS_EXCHANGE', DEFAULT_ORDER_EVENTS_EXCHANGE, env);
}

export function resolvePaymentEventsExchange(env: NodeJS.ProcessEnv = process.env): string {
  return resolve('PAYMENT_EVENTS_EXCHANGE', DEFAULT_PAYMENT_EVENTS_EXCHANGE, env);
}

export function resolveKitchenEventsExchange(env: NodeJS.ProcessEnv = process.env): string {
  return resolve('KITCHEN_EVENTS_EXCHANGE', DEFAULT_KITCHEN_EVENTS_EXCHANGE, env);
}

export function resolveCatalogEventsExchange(env: NodeJS.ProcessEnv = process.env): string {
  return resolve('CATALOG_EVENTS_EXCHANGE', DEFAULT_CATALOG_EVENTS_EXCHANGE, env);
}

export function resolveIdentityEventsExchange(env: NodeJS.ProcessEnv = process.env): string {
  return resolve('IDENTITY_EVENTS_EXCHANGE', DEFAULT_IDENTITY_EVENTS_EXCHANGE, env);
}

export function resolveReportingEventsExchange(env: NodeJS.ProcessEnv = process.env): string {
  return resolve('REPORTING_EVENTS_EXCHANGE', DEFAULT_REPORTING_EVENTS_EXCHANGE, env);
}

export function resolveNotificationEventsExchange(
  env: NodeJS.ProcessEnv = process.env,
): string {
  return resolve(
    'NOTIFICATION_EVENTS_EXCHANGE',
    DEFAULT_NOTIFICATION_EVENTS_EXCHANGE,
    env,
  );
}
