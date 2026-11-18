import { Controller, Get, Param, Query } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  availabilityQuerySchema,
  orderDatesQuerySchema,
  type AvailabilityQuery,
  type AvailabilityResponse,
  type OrderDatesQuery,
  type OrderDatesResponse,
} from '../availability/availability.schemas.js';
import { AvailabilityService } from '../availability/availability.service.js';
import type { PublicPageResponse } from './public-page.schemas.js';
import { PublicPageService } from './public-page.service.js';

/**
 * What a visitor needs to choose a service and a time without an account.
 * Booking itself still goes through `POST tenants/:tenantSlug/bookings`,
 * once the visitor has identified themselves.
 */
@ApiTags('public')
@Public()
@Controller('public/tenants/:tenantSlug')
export class PublicPageController {
  constructor(
    private readonly publicPageService: PublicPageService,
    private readonly availabilityService: AvailabilityService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'The public page of a tenant: its name and active services',
    description: '404 when the tenant does not exist or its page is off.',
  })
  page(@Param('tenantSlug') slug: string): Promise<PublicPageResponse> {
    return this.publicPageService.page(slug);
  }

  @Get('availability')
  @ApiOperation({
    summary: 'Free slots of a service, with the client rules (RF05)',
  })
  async availability(
    @Param('tenantSlug') slug: string,
    @Query({ schema: availabilityQuerySchema }) query: AvailabilityQuery,
  ): Promise<AvailabilityResponse> {
    const context = await this.publicPageService.visitorContext(slug);
    return this.availabilityService.query(context, query);
  }

  @Get('order-dates')
  @ApiOperation({
    summary:
      'Days and pickup times of an order service, with the client rules (RF19)',
  })
  async orderDates(
    @Param('tenantSlug') slug: string,
    @Query({ schema: orderDatesQuerySchema }) query: OrderDatesQuery,
  ): Promise<OrderDatesResponse> {
    const context = await this.publicPageService.visitorContext(slug);
    return this.availabilityService.orderDates(context, query);
  }
}
