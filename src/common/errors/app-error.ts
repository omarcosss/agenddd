import { HttpStatus } from '@nestjs/common';
import type { Translations } from '../../i18n/translations.js';

type LeafKeys<T> = {
  [K in keyof T & string]: T[K] extends string ? K : `${K}.${LeafKeys<T[K]>}`;
}[keyof T & string];

/** Keys of the `errors` catalog, without the namespace: `booking.slotUnavailable`. */
export type ErrorCode = LeafKeys<Translations['errors']>;

/**
 * A failure the caller can act on. It names a key of the `errors` catalog;
 * the exception filter turns it into a response whose `code` is that key and
 * whose `message` is translated for the request's language.
 */
export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly status: HttpStatus,
    readonly args: Record<string, string | number> = {},
  ) {
    super(code);
    this.name = 'AppError';
  }

  static notFound(code: ErrorCode, args?: Record<string, string | number>) {
    return new AppError(code, HttpStatus.NOT_FOUND, args);
  }

  static conflict(code: ErrorCode, args?: Record<string, string | number>) {
    return new AppError(code, HttpStatus.CONFLICT, args);
  }

  static unprocessable(
    code: ErrorCode,
    args?: Record<string, string | number>,
  ) {
    return new AppError(code, HttpStatus.UNPROCESSABLE_ENTITY, args);
  }

  static tooManyRequests(code: ErrorCode) {
    return new AppError(code, HttpStatus.TOO_MANY_REQUESTS);
  }

  static unavailable(code: ErrorCode) {
    return new AppError(code, HttpStatus.SERVICE_UNAVAILABLE);
  }

  static forbidden(code: ErrorCode) {
    return new AppError(code, HttpStatus.FORBIDDEN);
  }

  static unauthorized(code: ErrorCode, args?: Record<string, string | number>) {
    return new AppError(code, HttpStatus.UNAUTHORIZED, args);
  }
}
