import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { idSchema } from '../../common/validation/schemas.js';
import type { AuthUser } from '../auth/auth-types.js';
import {
  CurrentTenant,
  TenantAccess,
  type TenantContext,
} from './tenant-context.js';
import {
  addMemberSchema,
  createTenantSchema,
  updateMemberSchema,
  updateTenantSchema,
  type AddMemberDto,
  type CreateTenantDto,
  type MemberResponse,
  type TenantWithRoleResponse,
  type UpdateMemberDto,
  type UpdateTenantDto,
} from './tenants.schemas.js';
import { TenantsService, toTenantResponse } from './tenants.service.js';

@ApiTags('tenants')
@ApiBearerAuth()
@Controller('tenants')
export class TenantsController {
  constructor(private readonly tenantsService: TenantsService) {}

  @Post()
  @Can.Anyone()
  @ApiOperation({
    summary: 'Create a tenant; the caller becomes its owner (RF01)',
  })
  async create(
    @CurrentUser() user: AuthUser,
    @Body({ schema: createTenantSchema }) body: CreateTenantDto,
  ): Promise<TenantWithRoleResponse> {
    const tenant = await this.tenantsService.create(body, user.id);
    return { ...toTenantResponse(tenant), role: 'owner' };
  }

  @Get(':tenantSlug')
  @TenantAccess('view')
  @ApiOperation({ summary: 'A tenant and the role the caller has in it' })
  findOne(@CurrentTenant() context: TenantContext): TenantWithRoleResponse {
    return { ...toTenantResponse(context.tenant), role: context.role };
  }

  @Patch(':tenantSlug')
  @TenantAccess('administer')
  @ApiOperation({ summary: 'Update the settings of a tenant' })
  async update(
    @CurrentTenant() context: TenantContext,
    @Body({ schema: updateTenantSchema }) body: UpdateTenantDto,
  ): Promise<TenantWithRoleResponse> {
    const tenant = await this.tenantsService.update(context, body);
    return { ...toTenantResponse(tenant), role: context.role };
  }

  @Delete(':tenantSlug')
  @HttpCode(204)
  @TenantAccess('administer')
  @ApiOperation({
    summary: 'Delete a tenant with all its data, bookings included',
  })
  remove(@CurrentTenant() context: TenantContext): Promise<void> {
    return this.tenantsService.remove(context);
  }

  @Delete(':tenantSlug/membership')
  @HttpCode(204)
  @TenantAccess('view')
  @ApiOperation({
    summary:
      "Leave a tenant: it leaves the caller's list; a client with bookings stays hidden",
  })
  leave(@CurrentTenant() context: TenantContext): Promise<void> {
    return this.tenantsService.leave(context);
  }

  @Get(':tenantSlug/members')
  @TenantAccess('operate')
  @ApiOperation({ summary: 'List the members of a tenant' })
  listMembers(
    @CurrentTenant() context: TenantContext,
  ): Promise<MemberResponse[]> {
    return this.tenantsService.listMembers(context);
  }

  @Post(':tenantSlug/members')
  @TenantAccess('administer')
  @ApiOperation({
    summary: 'Add an existing user to a tenant with a role (RF07)',
  })
  addMember(
    @CurrentTenant() context: TenantContext,
    @Body({ schema: addMemberSchema }) body: AddMemberDto,
  ): Promise<MemberResponse> {
    return this.tenantsService.addMember(context, body);
  }

  @Patch(':tenantSlug/members/:userId')
  @TenantAccess('administer')
  @ApiOperation({ summary: 'Change the role of a member' })
  updateMember(
    @CurrentTenant() context: TenantContext,
    @Param('userId', { schema: idSchema }) userId: string,
    @Body({ schema: updateMemberSchema }) body: UpdateMemberDto,
  ): Promise<MemberResponse> {
    return this.tenantsService.setRole(context, userId, body.role);
  }

  @Delete(':tenantSlug/members/:userId')
  @HttpCode(204)
  @TenantAccess('administer')
  @ApiOperation({ summary: 'Remove a member from a tenant' })
  removeMember(
    @CurrentTenant() context: TenantContext,
    @Param('userId', { schema: idSchema }) userId: string,
  ): Promise<void> {
    return this.tenantsService.removeMember(context, userId);
  }
}
