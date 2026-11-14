import { BadRequestException } from '@nestjs/common';

/** A Standard Schema issue, as the validation pipe reports it. */
export interface SchemaIssue {
  message: string;
  path?: ReadonlyArray<PropertyKey | { key: PropertyKey }>;
}

export interface FieldError {
  path: string;
  message: string;
}

/** Thrown by the global validation pipe, with one entry per invalid field. */
export class ValidationFailedException extends BadRequestException {
  constructor(readonly fieldErrors: FieldError[]) {
    super('Validation failed');
  }

  /** `exceptionFactory` of the validation pipe. Issues arrive already translated. */
  static fromIssues(issues: readonly SchemaIssue[]): ValidationFailedException {
    return new ValidationFailedException(
      issues.map((issue) => ({
        path: (issue.path ?? [])
          .map((segment) =>
            String(typeof segment === 'object' ? segment.key : segment),
          )
          .join('.'),
        message: issue.message,
      })),
    );
  }
}
