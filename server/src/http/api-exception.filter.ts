import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiError } from './api-error.js';

/**
 * Renders every error as `{"error": CODE}`. Error messages are never logged:
 * parser errors can quote the request body.
 */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('HttpError');

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const error = toApiError(exception);
    if (error.status >= 500 && !(exception instanceof ApiError)) {
      this.logger.error(`Unhandled ${describe(exception)}`);
    }
    if (response.headersSent) {
      return;
    }
    response
      .status(error.status)
      .set(error.headers)
      .json({ error: error.code });
  }
}

export function toApiError(exception: unknown): ApiError {
  if (exception instanceof ApiError) {
    return exception;
  }
  if (exception instanceof HttpException) {
    return fromStatus(exception.getStatus());
  }
  const parserType = bodyParserErrorType(exception);
  if (parserType !== undefined) {
    switch (parserType) {
      case 'entity.too.large':
        return ApiError.requestTooLarge();
      case 'charset.unsupported':
      case 'encoding.unsupported':
        return ApiError.unsupportedMediaType();
      default:
        return ApiError.invalidRequest();
    }
  }
  return ApiError.internal();
}

function fromStatus(status: number): ApiError {
  switch (status) {
    case 400:
      return ApiError.invalidRequest();
    case 401:
      return ApiError.unauthorized();
    case 404:
    case 405:
      return ApiError.notFound();
    case 413:
      return ApiError.requestTooLarge();
    case 415:
      return ApiError.unsupportedMediaType();
    default:
      return ApiError.internal();
  }
}

/** body-parser marks its errors with a string `type` such as `entity.parse.failed`. */
function bodyParserErrorType(exception: unknown): string | undefined {
  if (
    typeof exception !== 'object' ||
    exception === null ||
    !('type' in exception)
  ) {
    return undefined;
  }
  const { type } = exception;
  return typeof type === 'string' ? type : undefined;
}

/** Error name and stack frames, without the message line. */
function describe(exception: unknown): string {
  if (!(exception instanceof Error)) {
    return typeof exception;
  }
  const frames = (exception.stack ?? '')
    .split('\n')
    .slice(1)
    .map((line) => line.trim())
    .join(' | ');
  return frames === '' ? exception.name : `${exception.name} ${frames}`;
}
