import { Logger } from '@nestjs/common';
import twilio from 'twilio';
import { maskPhone } from '../auth/phone.js';

/** Sends a plain-text message to an E.164 number. */
export interface SmsTransport {
  send(to: string, body: string): Promise<void>;
}

/** Injection token for the configured SMS transport. */
export const SMS_TRANSPORT = Symbol('SMS_TRANSPORT');

/** The error a transport lets out: a code, never the number or the text. */
export class SmsDeliveryError extends Error {
  constructor(readonly code: string) {
    super(`SMS not accepted by the provider: ${code}`);
    this.name = 'SmsDeliveryError';
  }
}

/** Development: writes the message to the log, with the number masked. Reaches nobody. */
export class LogSmsTransport implements SmsTransport {
  private readonly logger = new Logger('SMS');

  send(to: string, body: string): Promise<void> {
    this.logger.log(`To ${maskPhone(to)}:\n${body}`);
    return Promise.resolve();
  }
}

/** Keeps sent messages in memory, for tests. */
export class InMemorySmsTransport implements SmsTransport {
  readonly sent: { to: string; body: string }[] = [];
  /** Makes the next sends fail, one per call, to test what happens next. */
  private failures = 0;

  failNext(times = 1): void {
    this.failures += times;
  }

  send(to: string, body: string): Promise<void> {
    if (this.failures > 0) {
      this.failures -= 1;
      return Promise.reject(new SmsDeliveryError('simulated'));
    }
    this.sent.push({ to, body });
    return Promise.resolve();
  }

  clear(): void {
    this.sent.length = 0;
    this.failures = 0;
  }
}

/** The part of the Twilio client this transport uses. */
export interface TwilioMessages {
  create(params: {
    to: string;
    body: string;
    from?: string;
    messagingServiceSid?: string;
  }): Promise<unknown>;
}

/**
 * Plain SMS through Twilio Programmable Messaging (not Verify). `sender` is
 * a phone number in E.164 or a Messaging Service SID (`MG...`).
 */
export class TwilioSmsTransport implements SmsTransport {
  constructor(
    private readonly messages: TwilioMessages,
    private readonly sender: string,
  ) {}

  static fromCredentials(
    accountSid: string,
    authToken: string,
    sender: string,
  ): TwilioSmsTransport {
    return new TwilioSmsTransport(
      twilio(accountSid, authToken).messages,
      sender,
    );
  }

  async send(to: string, body: string): Promise<void> {
    const from = this.sender.startsWith('MG')
      ? { messagingServiceSid: this.sender }
      : { from: this.sender };
    try {
      await this.messages.create({ to, body, ...from });
    } catch (error) {
      const code = (error as { code?: unknown } | null)?.code;
      throw new SmsDeliveryError(
        typeof code === 'number' || typeof code === 'string'
          ? String(code)
          : 'unknown',
      );
    }
  }
}
