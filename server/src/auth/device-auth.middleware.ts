import { createHash, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { APP_CONFIG, type AppConfig } from '../config/app-config.js';
import { ApiError } from '../http/api-error.js';

const BEARER_PATTERN = /^Bearer +(\S+) *$/i;

/**
 * Guards protected routes. Runs before the body is parsed, so an invalid token
 * is rejected before any other check and the LLM is never reached.
 */
@Injectable()
export class DeviceAuthMiddleware implements NestMiddleware {
  private readonly expectedDigest: Buffer;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.expectedDigest = digest(config.deviceToken);
  }

  use(req: Request, res: Response, next: NextFunction): void {
    res.setHeader('Cache-Control', 'no-store');
    const token = bearerToken(req.headers.authorization);
    // Equal-length digests keep the comparison constant-time for any input.
    if (
      token === undefined ||
      !timingSafeEqual(digest(token), this.expectedDigest)
    ) {
      throw ApiError.unauthorized();
    }
    next();
  }
}

function bearerToken(header: string | undefined): string | undefined {
  return header === undefined ? undefined : BEARER_PATTERN.exec(header)?.[1];
}

function digest(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}
