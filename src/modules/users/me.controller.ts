import { Body, Controller, Get, Patch } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-types.js';
import { TenantsService } from '../tenants/tenants.service.js';
import {
  updateProfileSchema,
  type MeResponse,
  type UpdateProfileDto,
  type UserResponse,
} from './users.schemas.js';
import { UsersService } from './users.service.js';

@ApiTags('me')
@ApiBearerAuth()
@Can.Anyone()
@Controller('me')
export class MeController {
  constructor(
    private readonly usersService: UsersService,
    private readonly tenantsService: TenantsService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'The signed-in user and the tenants they belong to',
  })
  async me(@CurrentUser() user: AuthUser): Promise<MeResponse> {
    return {
      user,
      memberships: await this.tenantsService.listMemberships(user.id),
    };
  }

  @Patch()
  @ApiOperation({
    summary:
      'Update the name, date of birth, language and time zone of the signed-in user',
  })
  async update(
    @CurrentUser() user: AuthUser,
    @Body({ schema: updateProfileSchema }) body: UpdateProfileDto,
  ): Promise<UserResponse> {
    return (await this.usersService.updateProfile(user.id, body)) ?? user;
  }
}
