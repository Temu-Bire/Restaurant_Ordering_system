import { FixedWindowRateLimiter } from './rate-limiter.js';

describe('FixedWindowRateLimiter', () => {
  it('allows up to the limit and blocks beyond it', () => {
    let now = 1000000;
    const limiter = new FixedWindowRateLimiter(60000, () => now);
    expect(limiter.take('ip-1', 3).allowed).toBe(true);
    expect(limiter.take('ip-1', 3).allowed).toBe(true);
    const third = limiter.take('ip-1', 3);
    expect(third.allowed).toBe(true);
    expect(third.remaining).toBe(0);
    const fourth = limiter.take('ip-1', 3);
    expect(fourth.allowed).toBe(false);
    expect(fourth.retryAfterSec).toBeGreaterThan(0);
    void now;
  });

  it('tracks keys independently', () => {
    const limiter = new FixedWindowRateLimiter(60000, () => 1000000);
    limiter.take('ip-1', 1);
    expect(limiter.take('ip-1', 1).allowed).toBe(false);
    expect(limiter.take('ip-2', 1).allowed).toBe(true);
  });

  it('resets after the window passes', () => {
    let now = 1000000;
    const limiter = new FixedWindowRateLimiter(60000, () => now);
    expect(limiter.take('ip-1', 1).allowed).toBe(true);
    expect(limiter.take('ip-1', 1).allowed).toBe(false);
    now += 60001;
    expect(limiter.take('ip-1', 1).allowed).toBe(true);
  });
});
