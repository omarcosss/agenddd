import { Inject, Injectable, Logger } from '@nestjs/common';
import { TokenService } from '@nestjs/authentication';
import { AppError } from '../../common/errors/app-error.js';
import type { UserResponse } from '../users/users.schemas.js';
import { UsersService } from '../users/users.service.js';
import type { PhoneStartResponse, SessionResponse } from './auth.schemas.js';
import { RESEND_COOLDOWN_SECONDS } from './phone-throttle.js';
import {
  PHONE_VERIFIER,
  PhoneVerifierError,
  type PhoneVerifier,
} from './phone-verifier.js';
import { maskPhone } from './phone.js';

/**
 * Sign-in by phone. The verification provider owns the code from start to
 * finish; this service decides what an approved number means: a session,
 * for the account of that number or a new one, or a number added to the
 * account that is already signed in.
 *
 * Nothing here tells a caller whether a number has an account, and nothing
 * is logged beyond a masked number: never a code.
 */
@Injectable()
export class PhoneAuthService {
  private readonly logger = new Logger(PhoneAuthService.name);

  constructor(
    @Inject(PHONE_VERIFIER) private readonly verifier: PhoneVerifier | null,
    private readonly usersService: UsersService,
    private readonly tokenService: TokenService,
  ) {}

  /** Sends a code. The answer is the same whether or not the number has an account. */
  async start(phone: string, locale: string): Promise<PhoneStartResponse> {
    await this.guard(phone, 'start', (verifier) =>
      verifier.start(phone, locale),
    );
    return { status: 'sent', resendAfterSeconds: RESEND_COOLDOWN_SECONDS };
  }

  /** A session for the number's account, created on its first sign-in. */
  async signIn(
    phone: string,
    code: string,
    locale?: string,
  ): Promise<SessionResponse> {
    await this.assertCode(phone, code);
    const user = await this.usersService.findOrCreateByPhone(phone, locale);
    const tokens = await this.tokenService.issue(user.id, {
      method: 'otp',
      claims: { amr: ['otp', 'sms'] },
    });
    return { user, ...tokens };
  }

  /**
   * Adds a verified number to the signed-in account, for people who
   * registered by e-mail. No token is issued or revoked: every session of
   * the account carries on.
   */
  async link(
    userId: string,
    phone: string,
    code: string,
  ): Promise<UserResponse> {
    await this.assertCode(phone, code);
    const user = await this.usersService.attachPhone(userId, phone);
    if (user === 'in_use') {
      // Said only to someone who just proved they hold the number.
      throw AppError.conflict('auth.phoneInUse');
    }
    return user;
  }

  private async assertCode(phone: string, code: string): Promise<void> {
    const approved = await this.guard(phone, 'check', (verifier) =>
      verifier.check(phone, code),
    );
    if (!approved) {
      // Wrong, expired, already used or never sent: one answer for all.
      throw AppError.unauthorized('auth.invalidCode');
    }
  }

  /** Runs a call to the provider and turns its failures into errors a client may see. */
  private async guard<T>(
    phone: string,
    step: 'start' | 'check',
    call: (verifier: PhoneVerifier) => Promise<T>,
  ): Promise<T> {
    if (!this.verifier) {
      throw AppError.unavailable('auth.phoneUnavailable');
    }
    try {
      return await call(this.verifier);
    } catch (error) {
      const reason =
        error instanceof PhoneVerifierError ? error.reason : 'unavailable';
      this.logger.warn(
        `Phone verification ${step} failed: phone=${maskPhone(phone)} reason=${reason}`,
      );
      switch (reason) {
        case 'rate_limited':
          throw AppError.tooManyRequests('auth.tooManyAttempts');
        case 'invalid_number':
          throw AppError.unprocessable('auth.phoneInvalid');
        case 'unavailable':
          throw AppError.unavailable('auth.phoneUnavailable');
      }
    }
  }
}
