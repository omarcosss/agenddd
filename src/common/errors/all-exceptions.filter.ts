import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { I18nService } from '@nestjs/i18n';
import { AppError, type ErrorCode } from './app-error.js';
import type { ErrorResponse } from './error-response.js';
import { ValidationFailedException } from './validation.exception.js';

const CODE_BY_STATUS: Record<number, ErrorCode> = {
  [HttpStatus.BAD_REQUEST]: 'http.badRequest',
  [HttpStatus.UNAUTHORIZED]: 'http.unauthorized',
  [HttpStatus.FORBIDDEN]: 'http.forbidden',
  [HttpStatus.NOT_FOUND]: 'http.notFound',
  [HttpStatus.CONFLICT]: 'http.conflict',
  [HttpStatus.TOO_MANY_REQUESTS]: 'http.tooManyRequests',
};

/**
 * Gives every error the same shape (`ErrorResponse`) and language: domain
 * errors, validation failures, framework exceptions and unexpected ones.
 * Nothing about an unexpected error reaches the client.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  constructor(
    private readonly httpAdapterHost: HttpAdapterHost,
    private readonly i18nService: I18nService,
  ) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const body = this.toResponse(exception);
    if (body.statusCode >= 500) {
      this.logger.error(
        exception instanceof Error
          ? (exception.stack ?? exception.message)
          : String(exception),
      );
    }
    const { httpAdapter } = this.httpAdapterHost;
    httpAdapter.reply(host.switchToHttp().getResponse(), body, body.statusCode);
  }

  private toResponse(exception: unknown): ErrorResponse {
    if (exception instanceof AppError) {
      return {
        statusCode: exception.status,
        code: exception.code,
        message: this.translate(exception.code, exception.args),
      };
    }
    if (exception instanceof ValidationFailedException) {
      return {
        statusCode: exception.getStatus(),
        code: 'validation.failed',
        message: this.translate('validation.failed'),
        errors: exception.fieldErrors,
      };
    }
    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const fallback: ErrorCode =
        statusCode >= 500 ? 'http.internal' : 'http.badRequest';
      const generic = CODE_BY_STATUS[statusCode] ?? fallback;
      // Nest's own machine-readable code, e.g. `missing_credentials` from authentication.
      const errorCode = (exception as { errorCode?: unknown }).errorCode;
      return {
        statusCode,
        code: typeof errorCode === 'string' ? errorCode : generic,
        message: this.translate(generic),
      };
    }
    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'http.internal',
      message: this.translate('http.internal'),
    };
  }

  private translate(
    code: ErrorCode,
    args?: Record<string, string | number>,
  ): string {
    return this.i18nService.t(`errors.${code}`, { args });
  }
}
