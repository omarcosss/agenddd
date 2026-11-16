import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { CurrentLocale } from '@nestjs/i18n';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle, Throttle, ThrottlerGuard } from '@nestjs/throttler';
import {
  startPhoneSchema,
  verifyPhoneSchema,
  type PhoneStartResponse,
  type SessionResponse,
  type StartPhoneDto,
  type VerifyPhoneDto,
} from './auth.schemas.js';
import { PhoneAuthService } from './phone-auth.service.js';
import { CHECK_LIMITS, SEND_LIMITS } from './phone-throttle.js';

@ApiTags('auth')
@Public()
@UseGuards(ThrottlerGuard)
@Controller('auth/phone')
export class PhoneAuthController {
  constructor(private readonly phoneAuthService: PhoneAuthService) {}

  @Post('start')
  @HttpCode(200)
  @Throttle(SEND_LIMITS)
  @ApiOperation({
    summary: 'Send a sign-in code by SMS (RF07)',
    description:
      'The number is normalized to E.164; one without a country code is taken as Brazilian. The answer is the same whether or not the number has an account. Limited per number and per IP.',
  })
  start(
    @Body({ schema: startPhoneSchema }) body: StartPhoneDto,
    @CurrentLocale() locale: string,
  ): Promise<PhoneStartResponse> {
    return this.phoneAuthService.start(body.phone, locale);
  }

  @Post('verify')
  @HttpCode(200)
  @Throttle(CHECK_LIMITS)
  // The one-per-minute cooldown is about sending, not about checking.
  @SkipThrottle({ cooldown: true })
  @ApiOperation({
    summary: 'Exchange the SMS code for tokens',
    description:
      'The first sign-in of a number creates its account; `user.profileComplete` tells whether name and date of birth are still to be asked.',
  })
  verify(
    @Body({ schema: verifyPhoneSchema }) body: VerifyPhoneDto,
    @CurrentLocale() locale: string,
  ): Promise<SessionResponse> {
    return this.phoneAuthService.signIn(
      body.phone,
      body.code,
      body.locale ?? locale,
    );
  }
}
