import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Query,
  StreamableFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { z } from 'zod';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { idSchema } from '../../common/validation/schemas.js';
import {
  CurrentTenant,
  TenantAccess,
  type TenantContext,
} from '../tenants/tenant-context.js';
import {
  cancelBookingSchema,
  createBookingBodySchema,
  createQuoteDraftSchema,
  declineSchema,
  listBookingsQuerySchema,
  rescheduleBookingSchema,
  sendQuoteBodySchema,
  type BookingResponse,
  type CancelBookingDto,
  type CreateBookingDto,
  type CreateQuoteDraftDto,
  type DeclineDto,
  type ListBookingsQuery,
  type RescheduleBookingDto,
  type SendQuoteDto,
} from './bookings.schemas.js';
import { BookingsService } from './bookings.service.js';
import { MAX_QUOTE_IMAGES, MAX_QUOTE_IMAGE_BYTES } from './quote-images.js';

const quoteImageIndex = z.coerce.number().int().min(1).max(MAX_QUOTE_IMAGES);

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
  @UseInterceptors(
    FilesInterceptor('images', MAX_QUOTE_IMAGES, {
      limits: {
        fileSize: MAX_QUOTE_IMAGE_BYTES,
        fieldSize: 8 * 1024,
        fields: 1,
        files: MAX_QUOTE_IMAGES,
        parts: MAX_QUOTE_IMAGES + 2,
      },
    }),
  )
  @TenantAccess('view')
  @ApiOperation({
    summary: 'Book a slot, place an order or ask for a quote (RF06, RF20)',
    description:
      'The service decides: a slot needs `resourceId` and a free start; an order needs a pickup time from `GET order-dates`; a service on a quote becomes a request (`quote_requested`) that holds nothing. Quote requests may be sent as multipart with a `booking` JSON field and up to three `images` fields as client references. Answers 409 `booking.slotUnavailable` or `booking.dayFull` when the slot or the day was taken meanwhile. A signed-in user who is not a member becomes a client of the tenant.',
  })
  create(
    @CurrentTenant() context: TenantContext,
    @Body({ schema: createBookingBodySchema }) body: CreateBookingDto,
    @UploadedFiles() files: { buffer: Buffer }[] | undefined,
  ): Promise<BookingResponse> {
    return this.bookingsService.create(
      context,
      body,
      {},
      files?.map((file) => file.buffer),
    );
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

  @Post('quote-drafts')
  @TenantAccess('operate')
  @ApiOperation({
    summary: 'Create a private quote draft on behalf of a customer',
  })
  createQuoteDraft(
    @CurrentTenant() context: TenantContext,
    @Body({ schema: createQuoteDraftSchema }) body: CreateQuoteDraftDto,
  ): Promise<BookingResponse> {
    return this.bookingsService.create(context, body, {
      quoteDraft: true,
      draftPriceCents: body.priceCents,
    });
  }

  @Get(':bookingId/quote/images/:position')
  @TenantAccess('view')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async quoteImage(
    @CurrentTenant() context: TenantContext,
    @Param('bookingId', { schema: idSchema }) bookingId: string,
    @Param('position', { schema: quoteImageIndex }) position: number,
  ): Promise<StreamableFile> {
    const image = await this.bookingsService.quoteImage(
      context,
      bookingId,
      position,
    );
    return new StreamableFile(image, {
      type: 'image/webp',
      length: image.length,
    });
  }

  @Get(':bookingId/reference-images/:position')
  @TenantAccess('view')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async referenceImage(
    @CurrentTenant() context: TenantContext,
    @Param('bookingId', { schema: idSchema }) bookingId: string,
    @Param('position', { schema: quoteImageIndex }) position: number,
  ): Promise<StreamableFile> {
    const image = await this.bookingsService.referenceImage(
      context,
      bookingId,
      position,
    );
    return new StreamableFile(image, {
      type: 'image/webp',
      length: image.length,
    });
  }

  @Post(':bookingId/quote')
  @UseInterceptors(
    FilesInterceptor('images', MAX_QUOTE_IMAGES, {
      limits: {
        fileSize: MAX_QUOTE_IMAGE_BYTES,
        fieldSize: 8 * 1024,
        fields: 1,
        files: MAX_QUOTE_IMAGES,
        parts: MAX_QUOTE_IMAGES + 2,
      },
    }),
  )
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
    @Body({ schema: sendQuoteBodySchema }) body: SendQuoteDto,
    @UploadedFiles() files: { buffer: Buffer }[] | undefined,
  ): Promise<BookingResponse> {
    return this.bookingsService.sendQuote(
      context,
      bookingId,
      body,
      files?.map((file) => file.buffer),
    );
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
