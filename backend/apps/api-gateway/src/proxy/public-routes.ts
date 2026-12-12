const PUBLIC_ROUTES: Array<{ method: string; pattern: RegExp }> = [
  { method: 'POST', pattern: /^\/auth\/(register|login|forgot-password|reset-password)$/ },
  { method: 'GET', pattern: /^\/menu$/ },
  { method: 'GET', pattern: /^\/menu\/[^/]+$/ },
  { method: 'GET', pattern: /^\/categories$/ },
  { method: 'GET', pattern: /^\/settings$/ },
  { method: 'GET', pattern: /^\/settings\/delivery-quote$/ },
  { method: 'GET', pattern: /^\/tables$/ },
  { method: 'GET', pattern: /^\/tables\/[^/]+$/ },
  { method: 'GET', pattern: /^\/reviews\/food\/[^/]+$/ },
  { method: 'GET', pattern: /^\/reviews\/summary\/[^/]+$/ },
  { method: 'POST', pattern: /^\/payments\/webhook\/chapa$/ },
  { method: 'POST', pattern: /^\/payments\/[^/]+\/verify$/ },
  { method: 'GET', pattern: /^\/payments\/verify\/[^/]+$/ },
];

const AUTH_ENDPOINT_PATTERN = /^\/auth\/(login|register|forgot-password|reset-password)$/;

export function isPublicRoute(method: string, pathWithoutPrefix: string): boolean {
  return PUBLIC_ROUTES.some(
    (route) => route.method === method && route.pattern.test(pathWithoutPrefix),
  );
}

export function isAuthEndpoint(pathWithoutPrefix: string): boolean {
  return AUTH_ENDPOINT_PATTERN.test(pathWithoutPrefix);
}
