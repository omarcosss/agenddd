import twilio from 'twilio';
import {
  PhoneVerifierError,
  type PhoneVerifier,
  type PhoneVerifierFailure,
} from './phone-verifier.js';

/** The part of a Twilio Verify service this application uses. */
export interface TwilioVerifyService {
  verifications: {
    create(params: {
      to: string;
      channel: 'sms';
      locale?: string;
    }): Promise<unknown>;
  };
  verificationChecks: {
    create(params: { to: string; code: string }): Promise<{ status: string }>;
  };
}

/** Languages of this application that Verify has a message for. */
const VERIFY_LOCALES: Record<string, string> = { 'pt-BR': 'pt-BR', en: 'en' };

/** Twilio error codes, by what they mean here. Anything else is `unavailable`. */
const FAILURES: Record<number, PhoneVerifierFailure> = {
  // Max check attempts, max send attempts, concurrent requests for a number.
  60202: 'rate_limited',
  60203: 'rate_limited',
  60212: 'rate_limited',
  20429: 'rate_limited',
  // Invalid parameter (the number), landline, not a valid or reachable number.
  60200: 'invalid_number',
  60205: 'invalid_number',
  21211: 'invalid_number',
  21614: 'invalid_number',
};

const VERIFICATION_NOT_FOUND = 20404;

function failureOf(error: unknown): PhoneVerifierError {
  const { code, status } = (error ?? {}) as {
    code?: unknown;
    status?: unknown;
  };
  const known = typeof code === 'number' ? FAILURES[code] : undefined;
  return new PhoneVerifierError(
    known ?? (status === 429 ? 'rate_limited' : 'unavailable'),
  );
}

/**
 * Twilio Verify, SMS channel. Verify generates the code, sends it, keeps it
 * for 10 minutes and allows 5 checks and 5 sends per verification.
 */
export class TwilioVerifyClient implements PhoneVerifier {
  constructor(private readonly service: TwilioVerifyService) {}

  static fromCredentials(
    accountSid: string,
    authToken: string,
    serviceSid: string,
  ): TwilioVerifyClient {
    return new TwilioVerifyClient(
      twilio(accountSid, authToken).verify.v2.services(serviceSid),
    );
  }

  async start(phone: string, locale: string): Promise<void> {
    try {
      await this.service.verifications.create({
        to: phone,
        channel: 'sms',
        locale: VERIFY_LOCALES[locale],
      });
    } catch (error) {
      throw failureOf(error);
    }
  }

  async check(phone: string, code: string): Promise<boolean> {
    try {
      const check = await this.service.verificationChecks.create({
        to: phone,
        code,
      });
      return check.status === 'approved';
    } catch (error) {
      // No pending verification for the number: expired, already approved, or never started.
      if (
        (error as { code?: unknown } | null)?.code === VERIFICATION_NOT_FOUND
      ) {
        return false;
      }
      throw failureOf(error);
    }
  }
}
