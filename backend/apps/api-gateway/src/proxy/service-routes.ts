export type ServiceKey =
  | 'identity'
  | 'catalog'
  | 'order'
  | 'payment'
  | 'kitchen'
  | 'notification'
  | 'reporting';

export const SERVICE_ENV_KEYS: Record<ServiceKey, string> = {
  identity: 'IDENTITY_SERVICE_URL',
  catalog: 'CATALOG_SERVICE_URL',
  order: 'ORDER_SERVICE_URL',
  payment: 'PAYMENT_SERVICE_URL',
  kitchen: 'KITCHEN_SERVICE_URL',
  notification: 'NOTIFICATION_SERVICE_URL',
  reporting: 'REPORTING_SERVICE_URL',
};

export const DEFAULT_SERVICE_URLS: Record<ServiceKey, string> = {
  identity: 'http://localhost:3011',
  catalog: 'http://localhost:3012',
  order: 'http://localhost:3014',
  payment: 'http://localhost:3015',
  kitchen: 'http://localhost:3016',
  notification: 'http://localhost:3019',
  reporting: 'http://localhost:3020',
};

export const ROUTE_PREFIXES: Record<string, ServiceKey> = {
  auth: 'identity',
  users: 'identity',
  addresses: 'identity',
  menu: 'catalog',
  categories: 'catalog',
  settings: 'catalog',
  inventory: 'catalog',
  tables: 'catalog',
  reservations: 'catalog',
  reviews: 'catalog',
  orders: 'order',
  payments: 'payment',
  'cash-sessions': 'payment',
  tickets: 'kitchen',
  stations: 'kitchen',
  notifications: 'notification',
  reports: 'reporting',
};

export function resolveServiceKey(pathWithoutPrefix: string): ServiceKey | undefined {
  const firstSegment = pathWithoutPrefix.replace(/^\/+/, '').split('/')[0];
  return ROUTE_PREFIXES[firstSegment];
}
