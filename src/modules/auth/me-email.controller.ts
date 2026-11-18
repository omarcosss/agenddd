import { Body, Controller, Put, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle, Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { UserResponse } from '../users/users.schemas.js';
import type { AuthUser } from './auth-types.js';
import { changeEmailSchema, type ChangeEmailDto } from './auth.schemas.js';
import { CredentialsService } from './credentials.service.js';
import { CHECK_LIMITS } from './phone-throttle.js';

/** Changing the e-mail the signed-in account signs in with. */
@ApiTags('me')
@ApiBearerAuth()
@Can.Anyone()
@UseGuards(ThrottlerGuard)
@Controller('me/email')
export class MeEmailController {
  constructor(private readonly credentialsService: CredentialsService) {}

  @Put()
  // Guessing the current password is limited like guessing a code.
  @Throttle(CHECK_LIMITS)
  @SkipThrottle({ cooldown: true })
  @ApiOperation({
    summary: 'Change the e-mail of the signed-in user',
    description:
      'Takes the current password; an account without one (phone only) sets its first password here.',
  })
  change(
    @CurrentUser() user: AuthUser,
    @Body({ schema: changeEmailSchema }) body: ChangeEmailDto,
  ): Promise<UserResponse> {
    return this.credentialsService.changeEmail(user.id, body);
  }
}
