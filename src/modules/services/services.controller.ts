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
import { CurrentLocale } from '@nestjs/i18n';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SUPPORTED_LOCALES, type SupportedLocale } from '../../config/env.js';
import { idSchema } from '../../common/validation/schemas.js';
import {
  CurrentTenant,
  TenantAccess,
  type TenantContext,
} from '../tenants/tenant-context.js';
import {
  createServiceSchema,
  serviceHintsSchema,
  updateServiceSchema,
  type CreateServiceDto,
  type ServiceHintsDto,
  type ServiceHintsResponse,
  type ServiceResponse,
  type UpdateServiceDto,
} from './services.schemas.js';
import { ServiceHintsService } from './service-hints.service.js';
import { ServicesService } from './services.service.js';

@ApiTags('services')
@ApiBearerAuth()
@Controller('tenants/:tenantSlug/services')
export class ServicesController {
  constructor(
    private readonly servicesService: ServicesService,
    private readonly serviceHintsService: ServiceHintsService,
  ) {}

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

  @Post('hints')
  @HttpCode(200)
  @TenantAccess('operate')
  @ApiOperation({
    summary:
      'Hints about a service being typed; they never block saving (RF03)',
  })
  async hints(
    @CurrentTenant() context: TenantContext,
    @Body({ schema: serviceHintsSchema }) body: ServiceHintsDto,
    @CurrentLocale() locale: string,
  ): Promise<ServiceHintsResponse> {
    const supported =
      SUPPORTED_LOCALES.find((candidate) => candidate === locale) ??
      (context.tenant.defaultLocale as SupportedLocale);
    return {
      hints: await this.serviceHintsService.hints(
        context.tenant.id,
        body,
        supported,
      ),
    };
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
