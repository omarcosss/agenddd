/** Why the verification provider could not do what was asked. */
export type PhoneVerifierFailure =
  'rate_limited' | 'invalid_number' | 'unavailable';

/** The only error a `PhoneVerifier` lets out: a reason, and nothing of the provider's message. */
export class PhoneVerifierError extends Error {
  constructor(readonly reason: PhoneVerifierFailure) {
    super(`Phone verification failed: ${reason}`);
    this.name = 'PhoneVerifierError';
  }
}

/**
 * Proves that someone holds a phone number. The provider creates, sends,
 * stores and checks the code: the application never sees how, and never
 * keeps a code of its own. Twilio Verify is the implementation.
 */
export interface PhoneVerifier {
  /** Sends a code by SMS to an E.164 number, written in `locale`. */
  start(phone: string, locale: string): Promise<void>;
  /** Whether `code` is the one sent to `phone`. A wrong, used or expired code is `false`. */
  check(phone: string, code: string): Promise<boolean>;
}

/** Injection token for the configured verifier; `null` when none is. */
export const PHONE_VERIFIER = Symbol('PHONE_VERIFIER');
