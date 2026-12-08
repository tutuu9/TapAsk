import type { NestExpressApplication } from '@nestjs/platform-express';
import { requestContextMiddleware } from './http/request-context.js';

/**
 * HTTP settings shared by the server and the HTTP tests. The app must be
 * created with `bodyParser: false`: only POST /ask parses a body, after the
 * token check.
 */
export function configureApp(app: NestExpressApplication): void {
  app.disable('x-powered-by');
  app.set('etag', false);
  app.use(requestContextMiddleware());
}
