import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { CurrentLocale } from '@nestjs/i18n';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle, Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { UserResponse } from '../users/users.schemas.js';
import type { AuthUser } from './auth-types.js';
import {
  startPhoneSchema,
  verifyPhoneSchema,
  type PhoneStartResponse,
  type StartPhoneDto,
  type VerifyPhoneDto,
} from './auth.schemas.js';
import { PhoneAuthService } from './phone-auth.service.js';
import { CHECK_LIMITS, SEND_LIMITS } from './phone-throttle.js';

/** Adding a phone number to an account that signs in by e-mail. */
@ApiTags('me')
@ApiBearerAuth()
@Can.Anyone()
@UseGuards(ThrottlerGuard)
@Controller('me/phone')
export class MePhoneController {
  constructor(private readonly phoneAuthService: PhoneAuthService) {}

  @Post('start')
  @HttpCode(200)
  @Throttle(SEND_LIMITS)
  @ApiOperation({
    summary: 'Send a code to the number being added to the account',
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
    summary: 'Add the verified number to the signed-in account',
    description:
      'From then on the account can sign in by phone. Its sessions are not affected.',
  })
  verify(
    @CurrentUser() user: AuthUser,
    @Body({ schema: verifyPhoneSchema }) body: VerifyPhoneDto,
  ): Promise<UserResponse> {
    return this.phoneAuthService.link(user.id, body.phone, body.code);
  }
}
