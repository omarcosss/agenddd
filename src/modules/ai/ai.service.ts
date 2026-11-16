import { Inject, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import {
  AI_TEXT_PROVIDER,
  AiError,
  type AiErrorReason,
  type AiTextProvider,
} from './ai-text-provider.js';

export const AI_TIMEOUT_MS = 5_000;
export const AI_MAX_RETRIES = 1;

export interface AiJsonRequest<T> {
  /** Every call is made on behalf of exactly one tenant, and logged as such. */
  tenantId: string;
  /** Short name of the feature, for the logs. */
  purpose: string;
  system: string;
  prompt: string;
  /** Sent to the provider as JSON Schema and used to validate its answer. */
  schema: z.ZodType<T>;
}

/**
 * The one way the application talks to a language model. A call takes at
 * most 5 seconds, is tried at most twice, and its answer is parsed and
 * validated before anyone uses it. Every failure, including "no provider
 * configured", is an `AiError`: callers catch it and carry on without AI.
 */
@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(
    @Inject(AI_TEXT_PROVIDER)
    private readonly provider: AiTextProvider | null,
  ) {}

  /** Whether a provider is configured at all. */
  get enabled(): boolean {
    return this.provider !== null;
  }

  async generateJson<T>(request: AiJsonRequest<T>): Promise<T> {
    if (!this.provider) {
      throw new AiError('disabled');
    }
    const jsonSchema = z.toJSONSchema(request.schema);
    let reason: AiErrorReason = 'provider';
    for (let attempt = 0; attempt <= AI_MAX_RETRIES; attempt += 1) {
      try {
        const text = await this.callOnce(this.provider, request, jsonSchema);
        return this.parse(text, request.schema);
      } catch (error) {
        reason = error instanceof AiError ? error.reason : 'provider';
        // Only the kind of failure is logged, and nothing of it travels further.
        this.logger.warn(
          `AI call failed: purpose=${request.purpose} tenant=${request.tenantId} ` +
            `provider=${this.provider.name} attempt=${attempt + 1} reason=${reason}` +
            (error instanceof AiError ? '' : ` detail=${describe(error)}`),
        );
      }
    }
    throw new AiError(reason);
  }

  private async callOnce<T>(
    provider: AiTextProvider,
    request: AiJsonRequest<T>,
    jsonSchema: unknown,
  ): Promise<string> {
    const controller = new AbortController();
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new AiError('timeout'));
      }, AI_TIMEOUT_MS);
    });
    const call = provider.generateJson({
      system: request.system,
      prompt: request.prompt,
      jsonSchema,
      signal: controller.signal,
    });
    // A provider that ignores the signal must not surface later as an unhandled rejection.
    call.catch(() => undefined);
    try {
      return await Promise.race([call, timeout]);
    } finally {
      clearTimeout(timer);
    }
  }

  private parse<T>(text: string, schema: z.ZodType<T>): T {
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      throw new AiError('invalid_response');
    }
    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      throw new AiError('invalid_response');
    }
    return parsed.data;
  }
}

/** The kind of failure, never its message: provider messages can echo what was sent. */
function describe(error: unknown): string {
  const name = error instanceof Error ? error.name : typeof error;
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === 'number' ? `${name}(${status})` : name;
}
