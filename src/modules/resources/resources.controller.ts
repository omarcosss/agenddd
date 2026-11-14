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
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { idSchema } from '../../common/validation/schemas.js';
import {
  CurrentTenant,
  TenantAccess,
  type TenantContext,
} from '../tenants/tenant-context.js';
import {
  createResourceSchema,
  updateResourceSchema,
  type CreateResourceDto,
  type ResourceResponse,
  type UpdateResourceDto,
} from './resources.schemas.js';
import { ResourcesService, toResourceResponse } from './resources.service.js';

@ApiTags('resources')
@ApiBearerAuth()
@Controller('tenants/:tenantSlug/resources')
export class ResourcesController {
  constructor(private readonly resourcesService: ResourcesService) {}

  @Get()
  @TenantAccess('view')
  @ApiOperation({
    summary: 'List resources (RF02). Clients see only active ones',
  })
  async list(
    @CurrentTenant() context: TenantContext,
  ): Promise<ResourceResponse[]> {
    return (await this.resourcesService.list(context)).map(toResourceResponse);
  }

  @Get(':resourceId')
  @TenantAccess('view')
  @ApiOperation({ summary: 'Get a resource' })
  async findOne(
    @CurrentTenant() context: TenantContext,
    @Param('resourceId', { schema: idSchema }) resourceId: string,
  ): Promise<ResourceResponse> {
    return toResourceResponse(
      await this.resourcesService.get(context, resourceId),
    );
  }

  @Post()
  @TenantAccess('operate')
  @ApiOperation({ summary: 'Create a resource' })
  async create(
    @CurrentTenant() context: TenantContext,
    @Body({ schema: createResourceSchema }) body: CreateResourceDto,
  ): Promise<ResourceResponse> {
    return toResourceResponse(
      await this.resourcesService.create(context, body),
    );
  }

  @Patch(':resourceId')
  @TenantAccess('operate')
  @ApiOperation({ summary: 'Update a resource' })
  async update(
    @CurrentTenant() context: TenantContext,
    @Param('resourceId', { schema: idSchema }) resourceId: string,
    @Body({ schema: updateResourceSchema }) body: UpdateResourceDto,
  ): Promise<ResourceResponse> {
    return toResourceResponse(
      await this.resourcesService.update(context, resourceId, body),
    );
  }

  @Delete(':resourceId')
  @HttpCode(204)
  @TenantAccess('operate')
  @ApiOperation({ summary: 'Delete a resource that has no bookings' })
  remove(
    @CurrentTenant() context: TenantContext,
    @Param('resourceId', { schema: idSchema }) resourceId: string,
  ): Promise<void> {
    return this.resourcesService.remove(context, resourceId);
  }
}
