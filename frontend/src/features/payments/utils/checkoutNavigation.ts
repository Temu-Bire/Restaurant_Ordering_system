const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

// Only Chapa's real hosted page should leave the app. Same-origin or loopback
// URLs are handled by the in-app checkout route, so a stale localhost URL from
// the backend can never redirect a deployed user off-site.
export function isExternalCheckoutUrl(checkoutUrl: string): boolean {
  if (!checkoutUrl.startsWith("http")) return false;

  try {
    const target = new URL(checkoutUrl);
    if (target.origin === window.location.origin) return false;

    const targetIsLoopback = LOOPBACK_HOSTS.has(target.hostname);
    const appIsLoopback = LOOPBACK_HOSTS.has(window.location.hostname);
    return !(targetIsLoopback && !appIsLoopback);
  } catch {
    return false;
  }
}