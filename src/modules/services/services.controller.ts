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
  createServiceSchema,
  updateServiceSchema,
  type CreateServiceDto,
  type ServiceResponse,
  type UpdateServiceDto,
} from './services.schemas.js';
import { ServicesService } from './services.service.js';

@ApiTags('services')
@ApiBearerAuth()
@Controller('tenants/:tenantSlug/services')
export class ServicesController {
  constructor(private readonly servicesService: ServicesService) {}

  @Get()
  @TenantAccess('view')
  @ApiOperation({
    summary: 'List services (RF03). Clients see only active ones',
  })
  list(@CurrentTenant() context: TenantContext): Promise<ServiceResponse[]> {
    return this.servicesService.list(context);
  }

  @Get(':serviceId')
  @TenantAccess('view')
  @ApiOperation({ summary: 'Get a service' })
  findOne(
    @CurrentTenant() context: TenantContext,
    @Param('serviceId', { schema: idSchema }) serviceId: string,
  ): Promise<ServiceResponse> {
    return this.servicesService.get(context, serviceId);
  }

  @Post()
  @TenantAccess('operate')
  @ApiOperation({
    summary: 'Create a service with its duration, price and eligible resources',
  })
  create(
    @CurrentTenant() context: TenantContext,
    @Body({ schema: createServiceSchema }) body: CreateServiceDto,
  ): Promise<ServiceResponse> {
    return this.servicesService.create(context, body);
  }

  @Patch(':serviceId')
  @TenantAccess('operate')
  @ApiOperation({ summary: 'Update a service' })
  update(
    @CurrentTenant() context: TenantContext,
    @Param('serviceId', { schema: idSchema }) serviceId: string,
    @Body({ schema: updateServiceSchema }) body: UpdateServiceDto,
  ): Promise<ServiceResponse> {
    return this.servicesService.update(context, serviceId, body);
  }

  @Delete(':serviceId')
  @HttpCode(204)
  @TenantAccess('operate')
  @ApiOperation({ summary: 'Delete a service that has no bookings' })
  remove(
    @CurrentTenant() context: TenantContext,
    @Param('serviceId', { schema: idSchema }) serviceId: string,
  ): Promise<void> {
    return this.servicesService.remove(context, serviceId);
  }
}
