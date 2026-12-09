import { Injectable, type NestMiddleware } from '@nestjs/common';
import express, {
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import { ApiError } from '../http/api-error.js';

export const MAX_ASK_BODY_BYTES = 4096;

/**
 * Checks the media type and parses the JSON body of POST /ask and
 * POST /decode. Parser errors are thrown so the global filter maps them to
 * contract codes.
 */
@Injectable()
export class AskBodyMiddleware implements NestMiddleware {
  private readonly parse = express.json({
    limit: MAX_ASK_BODY_BYTES,
    strict: true,
    type: () => true,
  });

  async use(req: Request, res: Response, next: NextFunction): Promise<void> {
    if (!isJsonUtf8(req.headers['content-type'])) {
      throw ApiError.unsupportedMediaType();
    }
    await new Promise<void>((resolve, reject) => {
      this.parse(req, res, (error?: unknown) => {
        if (error === undefined || error === null) {
          resolve();
        } else {
          reject(error instanceof Error ? error : ApiError.invalidRequest());
        }
      });
    });
    next();
  }
}

/** `application/json`, optionally with `charset=utf-8`. */
export function isJsonUtf8(contentType: string | undefined): boolean {
  if (contentType === undefined) {
    return false;
  }
  const [mediaType = '', ...params] = contentType
    .split(';')
    .map((part) => part.trim());
  if (mediaType.toLowerCase() !== 'application/json') {
    return false;
  }
  return params.every((param) => {
    const [name = '', value = ''] = param.split('=').map((part) => part.trim());
    if (name.toLowerCase() !== 'charset') {
      return true;
    }
    const charset = value.replace(/^"(.*)"$/, '$1').toLowerCase();
    return charset === 'utf-8' || charset === 'utf8';
  });
}
