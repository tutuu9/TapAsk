import type { AppConfig } from '../config/app-config.js';
import { ApiError } from '../http/api-error.js';
import { AskRateLimiter } from './ask-rate-limiter.js';

function limiterAt(clock: { now: number }, limit = 6): AskRateLimiter {
  const config = { askRateLimitPerMinute: limit } as AppConfig;
  return new AskRateLimiter(config, () => clock.now);
}

function retryAfterOf(action: () => void): string | undefined {
  try {
    action();
  } catch (error) {
    if (error instanceof ApiError && error.code === 'RATE_LIMITED') {
      return error.headers['Retry-After'];
    }
    throw error;
  }
  return undefined;
}

describe('AskRateLimiter', () => {
  it('accepts six requests in any 60 seconds and rejects the seventh', () => {
    const clock = { now: 1_000_000 };
    const limiter = limiterAt(clock);
    for (let i = 0; i < 6; i += 1) {
      limiter.consume('device');
      clock.now += 1000;
    }
    // The first request was 6 s ago, so it leaves the window in 54 s.
    expect(retryAfterOf(() => limiter.consume('device'))).toBe('54');
  });

  it('slides the window instead of resetting it each minute', () => {
    const clock = { now: 0 };
    const limiter = limiterAt(clock, 2);
    limiter.consume('device');
    clock.now = 30_000;
    limiter.consume('device');
    clock.now = 59_999;
    expect(retryAfterOf(() => limiter.consume('device'))).toBe('1');
    clock.now = 60_000;
    expect(retryAfterOf(() => limiter.consume('device'))).toBeUndefined();
    expect(retryAfterOf(() => limiter.consume('device'))).toBe('30');
  });

  it('does not count rejected requests', () => {
    const clock = { now: 0 };
    const limiter = limiterAt(clock, 1);
    limiter.consume('device');
    for (let i = 0; i < 5; i += 1) {
      clock.now += 10_000;
      expect(retryAfterOf(() => limiter.consume('device'))).toBeDefined();
    }
    clock.now = 60_001;
    expect(retryAfterOf(() => limiter.consume('device'))).toBeUndefined();
  });

  it('keeps separate buckets per key', () => {
    const limiter = limiterAt({ now: 0 }, 1);
    limiter.consume('a');
    expect(retryAfterOf(() => limiter.consume('b'))).toBeUndefined();
  });
});
