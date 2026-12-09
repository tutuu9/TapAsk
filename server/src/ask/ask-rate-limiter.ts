import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../common/clock.js';
import { APP_CONFIG, type AppConfig } from '../config/app-config.js';
import { ApiError } from '../http/api-error.js';

const WINDOW_MS = 60_000;

/**
 * Sliding 60-second window of accepted requests per key. POST /ask and
 * POST /decode use separate keys and limits. State is kept in memory of one
 * process and resets on restart.
 */
@Injectable()
export class AskRateLimiter {
  private readonly accepted = new Map<string, number[]>();
  private readonly limit: number;

  constructor(
    @Inject(APP_CONFIG) config: AppConfig,
    @Inject(CLOCK) private readonly now: Clock,
  ) {
    this.limit = config.askRateLimitPerMinute;
  }

  /**
   * Records an accepted request or throws RATE_LIMITED with Retry-After.
   * `limit` overrides the POST /ask limit for other routes with own keys.
   */
  consume(key: string, limit = this.limit): void {
    const now = this.now();
    const recent = (this.accepted.get(key) ?? []).filter(
      (time) => time > now - WINDOW_MS,
    );
    const oldest = recent[0];
    if (recent.length >= limit && oldest !== undefined) {
      this.accepted.set(key, recent);
      const retryAfter = Math.max(
        1,
        Math.ceil((oldest + WINDOW_MS - now) / 1000),
      );
      throw ApiError.rateLimited(retryAfter);
    }
    recent.push(now);
    this.accepted.set(key, recent);
  }
}
