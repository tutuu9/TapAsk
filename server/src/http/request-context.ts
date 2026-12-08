import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

const REQUEST_ID = 'requestId';

/**
 * Assigns a request id and writes one access line per request: method, matched
 * route, status, duration and id. Headers, query strings and bodies stay out.
 */
export function requestContextMiddleware(): (
  req: Request,
  res: Response,
  next: NextFunction,
) => void {
  const logger = new Logger('Access');
  return (req, res, next) => {
    const id = randomUUID();
    res.locals[REQUEST_ID] = id;
    res.setHeader('X-Request-Id', id);
    const started = process.hrtime.bigint();
    res.on('finish', () => {
      const ms = Number((process.hrtime.bigint() - started) / 1_000_000n);
      logger.log(
        `${req.method} ${matchedRoute(req)} ${res.statusCode} ${ms}ms id=${id}`,
      );
    });
    next();
  };
}

export function requestIdOf(res: Response): string {
  const id: unknown = res.locals[REQUEST_ID];
  return typeof id === 'string' ? id : 'unknown';
}

/** Route template for matched requests; unmatched paths are not echoed. */
function matchedRoute(req: Request): string {
  const route: unknown = req.route;
  if (typeof route === 'object' && route !== null && 'path' in route) {
    const { path } = route;
    if (typeof path === 'string') {
      return `${req.baseUrl}${path}`;
    }
  }
  return '(unmatched)';
}
