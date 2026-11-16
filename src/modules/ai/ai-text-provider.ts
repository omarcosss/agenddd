/** Why a call to the text provider produced nothing usable. */
export type AiErrorReason =
  'disabled' | 'timeout' | 'provider' | 'invalid_response';

/**
 * The only error the AI layer lets out. It carries a reason and nothing of
 * the provider's own message, so no technical detail can reach an HTTP
 * client; callers catch it and fall back to their default behaviour.
 */
export class AiError extends Error {
  constructor(readonly reason: AiErrorReason) {
    super(`AI text generation failed: ${reason}`);
    this.name = 'AiError';
  }
}

export interface AiTextRequest {
  /** What the model must do. Never contains text typed by a user. */
  system: string;
  /** The data to work on, with any user-written text delimited as data. */
  prompt: string;
  /** JSON Schema the answer must follow. */
  jsonSchema: unknown;
  /** Aborted when the caller's time budget runs out. */
  signal: AbortSignal;
}

/**
 * A language model that answers with JSON. Gemini is the first; another
 * provider is a further implementation registered under the same token,
 * like `NotificationChannel`. `generateJson()` resolves to the raw text of
 * the answer and rejects with whatever the provider throws: timeouts,
 * retries, parsing and error mapping belong to `AiService`.
 */
export interface AiTextProvider {
  readonly name: string;
  generateJson(request: AiTextRequest): Promise<string>;
}

/** Injection token for the configured provider; `null` when none is. */
export const AI_TEXT_PROVIDER = Symbol('AI_TEXT_PROVIDER');
