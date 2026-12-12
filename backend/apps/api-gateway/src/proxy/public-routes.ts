const PUBLIC_ROUTES: Array<{ method: string; pattern: RegExp }> = [
  { method: 'POST', pattern: /^\/auth\/(register|login|forgot-password|reset-password)$/ },
  { method: 'GET', pattern: /^\/menu$/ },
  { method: 'GET', pattern: /^\/menu\/[^/]+$/ },
  { method: 'GET', pattern: /^\/categories$/ },
  { method: 'GET', pattern: /^\/branches$/ },
  { method: 'GET', pattern: /^\/branches\/[^/]+$/ },
  { method: 'GET', pattern: /^\/settings$/ },
  { method: 'GET', pattern: /^\/settings\/branch\/[^/]+$/ },
  { method: 'GET', pattern: /^\/tables$/ },
  { method: 'GET', pattern: /^\/delivery\/config$/ },
  { method: 'GET', pattern: /^\/delivery\/tiers$/ },
  { method: 'POST', pattern: /^\/delivery\/quote$/ },
  { method: 'GET', pattern: /^\/reviews\/food\/[^/]+$/ },
  { method: 'GET', pattern: /^\/reviews\/summary\/[^/]+$/ },
  { method: 'GET', pattern: /^\/promotions$/ },
  { method: 'GET', pattern: /^\/promotions\/valid$/ },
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
