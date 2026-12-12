export type ServiceKey =
  | 'identity'
  | 'catalog'
  | 'inventory'
  | 'order'
  | 'payment'
  | 'kitchen'
  | 'workforce'
  | 'engagement'
  | 'notification'
  | 'reporting';

export const SERVICE_ENV_KEYS: Record<ServiceKey, string> = {
  identity: 'IDENTITY_SERVICE_URL',
  catalog: 'CATALOG_SERVICE_URL',
  inventory: 'INVENTORY_SERVICE_URL',
  order: 'ORDER_SERVICE_URL',
  payment: 'PAYMENT_SERVICE_URL',
  kitchen: 'KITCHEN_SERVICE_URL',
  workforce: 'WORKFORCE_SERVICE_URL',
  engagement: 'ENGAGEMENT_SERVICE_URL',
  notification: 'NOTIFICATION_SERVICE_URL',
  reporting: 'REPORTING_SERVICE_URL',
};

export const DEFAULT_SERVICE_URLS: Record<ServiceKey, string> = {
  identity: 'http://localhost:3011',
  catalog: 'http://localhost:3012',
  inventory: 'http://localhost:3013',
  order: 'http://localhost:3014',
  payment: 'http://localhost:3015',
  kitchen: 'http://localhost:3016',
  workforce: 'http://localhost:3017',
  engagement: 'http://localhost:3018',
  notification: 'http://localhost:3019',
  reporting: 'http://localhost:3020',
};

export const ROUTE_PREFIXES: Record<string, ServiceKey> = {
  auth: 'identity',
  users: 'identity',
  addresses: 'identity',
  menu: 'catalog',
  categories: 'catalog',
  branches: 'catalog',
  settings: 'catalog',
  inventory: 'inventory',
  suppliers: 'inventory',
  'purchase-orders': 'inventory',
  transfers: 'inventory',
  orders: 'order',
  tables: 'order',
  reservations: 'order',
  delivery: 'order',
  payments: 'payment',
  'cash-sessions': 'payment',
  tickets: 'kitchen',
  stations: 'kitchen',
  employees: 'workforce',
  shifts: 'workforce',
  attendance: 'workforce',
  reviews: 'engagement',
  loyalty: 'engagement',
  promotions: 'engagement',
  notifications: 'notification',
  reports: 'reporting',
};

export function resolveServiceKey(pathWithoutPrefix: string): ServiceKey | undefined {
  const firstSegment = pathWithoutPrefix.replace(/^\/+/, '').split('/')[0];
  return ROUTE_PREFIXES[firstSegment];
}
