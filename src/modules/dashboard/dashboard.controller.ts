import { Controller, Get, Query } from '@nestjs/common';
import { CurrentLocale } from '@nestjs/i18n';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SUPPORTED_LOCALES, type SupportedLocale } from '../../config/env.js';
import {
  CurrentTenant,
  TenantAccess,
  type TenantContext,
} from '../tenants/tenant-context.js';
import {
  dashboardSummaryQuerySchema,
  type DashboardSummaryQuery,
  type DashboardSummaryResponse,
} from './dashboard.schemas.js';
import { DashboardService } from './dashboard.service.js';

@ApiTags('dashboard')
@ApiBearerAuth()
@Controller('tenants/:tenantSlug/dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('summary')
  @TenantAccess('operate')
  @ApiOperation({
    summary:
      'Bookings, cancellations, occupancy and free windows of a day (RF11)',
    description:
      'The figures are computed by the API. `narrative` is a short text about them in the language of the request, or `null`.',
  })
  summary(
    @CurrentTenant() context: TenantContext,
    @Query({ schema: dashboardSummaryQuerySchema })
    query: DashboardSummaryQuery,
    @CurrentLocale() locale: string,
  ): Promise<DashboardSummaryResponse> {
    const supported =
      SUPPORTED_LOCALES.find((candidate) => candidate === locale) ??
      (context.tenant.defaultLocale as SupportedLocale);
    return this.dashboardService.summary(context, query, supported);
  }
}
