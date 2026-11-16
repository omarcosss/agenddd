import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CurrentTenant,
  TenantAccess,
  type TenantContext,
} from '../tenants/tenant-context.js';
import {
  orderDatesQuerySchema,
  type OrderDatesQuery,
  type OrderDatesResponse,
} from './availability.schemas.js';
import { AvailabilityService } from './availability.service.js';

@ApiTags('availability')
@ApiBearerAuth()
@Controller('tenants/:tenantSlug/order-dates')
export class OrderDatesController {
  constructor(private readonly availabilityService: AvailabilityService) {}

  @Get()
  @TenantAccess('view')
  @ApiOperation({
    summary: 'Days and pickup times of an order service (RF19)',
    description:
      'Days follow the establishment hours and exceptions, and each lists the orders it still takes. For clients the first time is after the production time and the minimum notice, and the last within the booking horizon.',
  })
  list(
    @CurrentTenant() context: TenantContext,
    @Query({ schema: orderDatesQuerySchema }) query: OrderDatesQuery,
  ): Promise<OrderDatesResponse> {
    return this.availabilityService.orderDates(context, query);
  }
}
