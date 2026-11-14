import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CurrentTenant,
  TenantAccess,
  type TenantContext,
} from '../tenants/tenant-context.js';
import {
  availabilityQuerySchema,
  type AvailabilityQuery,
  type AvailabilityResponse,
} from './availability.schemas.js';
import { AvailabilityService } from './availability.service.js';

@ApiTags('availability')
@ApiBearerAuth()
@Controller('tenants/:tenantSlug/availability')
export class AvailabilityController {
  constructor(private readonly availabilityService: AvailabilityService) {}

  @Get()
  @TenantAccess('view')
  @ApiOperation({
    summary: 'Free slots of a service, per eligible resource (RF05)',
    description:
      'Slots respect working hours, exceptions and existing bookings. For clients they also respect the minimum notice and the booking horizon of the tenant.',
  })
  query(
    @CurrentTenant() context: TenantContext,
    @Query({ schema: availabilityQuerySchema }) query: AvailabilityQuery,
  ): Promise<AvailabilityResponse> {
    return this.availabilityService.query(context, query);
  }
}
