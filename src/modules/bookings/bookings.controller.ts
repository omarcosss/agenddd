import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { idSchema } from '../../common/validation/schemas.js';
import {
  CurrentTenant,
  TenantAccess,
  type TenantContext,
} from '../tenants/tenant-context.js';
import {
  createBookingSchema,
  listBookingsQuerySchema,
  rescheduleBookingSchema,
  type BookingResponse,
  type CreateBookingDto,
  type ListBookingsQuery,
  type RescheduleBookingDto,
} from './bookings.schemas.js';
import { BookingsService } from './bookings.service.js';

@ApiTags('bookings')
@ApiBearerAuth()
@Controller('tenants/:tenantSlug/bookings')
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Get()
  @TenantAccess('view')
  @ApiOperation({
    summary: 'List bookings. Staff see all of them; clients their own',
  })
  list(
    @CurrentTenant() context: TenantContext,
    @Query({ schema: listBookingsQuerySchema }) query: ListBookingsQuery,
  ): Promise<BookingResponse[]> {
    return this.bookingsService.list(context, query);
  }

  @Get(':bookingId')
  @TenantAccess('view')
  @ApiOperation({ summary: 'Get a booking' })
  findOne(
    @CurrentTenant() context: TenantContext,
    @Param('bookingId', { schema: idSchema }) bookingId: string,
  ): Promise<BookingResponse> {
    return this.bookingsService.get(context, bookingId);
  }

  @Post()
  @TenantAccess('view')
  @ApiOperation({
    summary: 'Book a free slot (RF06)',
    description:
      'Answers 409 `booking.slotUnavailable` when the slot was taken meanwhile. A signed-in user who is not a member becomes a client of the tenant.',
  })
  create(
    @CurrentTenant() context: TenantContext,
    @Body({ schema: createBookingSchema }) body: CreateBookingDto,
  ): Promise<BookingResponse> {
    return this.bookingsService.create(context, body);
  }

  @Post(':bookingId/reschedule')
  @HttpCode(200)
  @TenantAccess('view')
  @ApiOperation({ summary: 'Move a booking to another free slot (RF06)' })
  reschedule(
    @CurrentTenant() context: TenantContext,
    @Param('bookingId', { schema: idSchema }) bookingId: string,
    @Body({ schema: rescheduleBookingSchema }) body: RescheduleBookingDto,
  ): Promise<BookingResponse> {
    return this.bookingsService.reschedule(context, bookingId, body);
  }

  @Post(':bookingId/cancel')
  @HttpCode(200)
  @TenantAccess('view')
  @ApiOperation({ summary: 'Cancel a booking, which frees its slot (RF06)' })
  cancel(
    @CurrentTenant() context: TenantContext,
    @Param('bookingId', { schema: idSchema }) bookingId: string,
  ): Promise<BookingResponse> {
    return this.bookingsService.cancel(context, bookingId);
  }
}
