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
  cancelBookingSchema,
  createBookingSchema,
  declineSchema,
  listBookingsQuerySchema,
  rescheduleBookingSchema,
  sendQuoteSchema,
  type BookingResponse,
  type CancelBookingDto,
  type CreateBookingDto,
  type DeclineDto,
  type ListBookingsQuery,
  type RescheduleBookingDto,
  type SendQuoteDto,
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
    summary: 'Book a slot, place an order or ask for a quote (RF06, RF20)',
    description:
      'The service decides: a slot needs `resourceId` and a free start; an order needs a pickup time from `GET order-dates`; a service on a quote becomes a request (`quote_requested`) that holds nothing. Answers 409 `booking.slotUnavailable` or `booking.dayFull` when the slot or the day was taken meanwhile. A signed-in user who is not a member becomes a client of the tenant.',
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
  @ApiOperation({
    summary:
      'Move a confirmed booking to another free slot or pickup time (RF06)',
  })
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
  @ApiOperation({
    summary: 'Cancel a booking or withdraw a request for a quote (RF06)',
    description:
      'Accepts an optional reason (up to 1,000 characters). The authenticated user and cancellation time are recorded by the API.',
  })
  cancel(
    @CurrentTenant() context: TenantContext,
    @Param('bookingId', { schema: idSchema }) bookingId: string,
    @Body({ schema: cancelBookingSchema }) body: CancelBookingDto,
  ): Promise<BookingResponse> {
    return this.bookingsService.cancel(context, bookingId, body);
  }

  @Post(':bookingId/quote')
  @HttpCode(200)
  @TenantAccess('operate')
  @ApiOperation({
    summary: 'Send the price of a requested quote, or send it again (RF20)',
    description:
      'Moves the booking to `quote_sent`. It holds nothing until the client accepts; it expires after `validityDays` (the tenant default when absent).',
  })
  sendQuote(
    @CurrentTenant() context: TenantContext,
    @Param('bookingId', { schema: idSchema }) bookingId: string,
    @Body({ schema: sendQuoteSchema }) body: SendQuoteDto,
  ): Promise<BookingResponse> {
    return this.bookingsService.sendQuote(context, bookingId, body);
  }

  @Post(':bookingId/quote/accept')
  @HttpCode(200)
  @TenantAccess('view')
  @ApiOperation({
    summary: 'Accept a quote: the booking is confirmed (RF20)',
    description:
      'Only the client of the booking. Production time, capacity and the slot are checked again; 409 when the time is no longer available.',
  })
  acceptQuote(
    @CurrentTenant() context: TenantContext,
    @Param('bookingId', { schema: idSchema }) bookingId: string,
  ): Promise<BookingResponse> {
    return this.bookingsService.acceptQuote(context, bookingId);
  }

  @Post(':bookingId/quote/decline')
  @HttpCode(200)
  @TenantAccess('view')
  @ApiOperation({ summary: 'Decline a quote (RF20)' })
  declineQuote(
    @CurrentTenant() context: TenantContext,
    @Param('bookingId', { schema: idSchema }) bookingId: string,
  ): Promise<BookingResponse> {
    return this.bookingsService.declineQuote(context, bookingId);
  }

  @Post(':bookingId/decline')
  @HttpCode(200)
  @TenantAccess('operate')
  @ApiOperation({ summary: 'Turn down a request for a quote (RF20)' })
  declineRequest(
    @CurrentTenant() context: TenantContext,
    @Param('bookingId', { schema: idSchema }) bookingId: string,
    @Body({ schema: declineSchema }) body: DeclineDto,
  ): Promise<BookingResponse> {
    return this.bookingsService.declineRequest(context, bookingId, body);
  }
}
