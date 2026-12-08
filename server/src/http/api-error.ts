export type ApiErrorCode =
  | 'INVALID_REQUEST'
  | 'INVALID_PRESET'
  | 'UNAUTHORIZED'
  | 'NOT_FOUND'
  | 'REQUEST_TOO_LARGE'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR'
  | 'UPSTREAM_UNAVAILABLE'
  | 'UPSTREAM_TIMEOUT';

/** An error the proxy reports as `{"error": code}` with the given status. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode,
    readonly headers: Readonly<Record<string, string>> = {},
  ) {
    super(code);
    this.name = 'ApiError';
  }

  static invalidRequest(): ApiError {
    return new ApiError(400, 'INVALID_REQUEST');
  }

  static invalidPreset(): ApiError {
    return new ApiError(400, 'INVALID_PRESET');
  }

  static unauthorized(): ApiError {
    return new ApiError(401, 'UNAUTHORIZED', { 'WWW-Authenticate': 'Bearer' });
  }

  static notFound(): ApiError {
    return new ApiError(404, 'NOT_FOUND');
  }

  static requestTooLarge(): ApiError {
    return new ApiError(413, 'REQUEST_TOO_LARGE');
  }

  static unsupportedMediaType(): ApiError {
    return new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE');
  }

  static rateLimited(retryAfterSeconds: number): ApiError {
    return new ApiError(429, 'RATE_LIMITED', {
      'Retry-After': String(retryAfterSeconds),
    });
  }

  static internal(): ApiError {
    return new ApiError(500, 'INTERNAL_ERROR');
  }

  static upstreamUnavailable(): ApiError {
    return new ApiError(503, 'UPSTREAM_UNAVAILABLE');
  }

  static upstreamTimeout(): ApiError {
    return new ApiError(504, 'UPSTREAM_TIMEOUT');
  }
}
