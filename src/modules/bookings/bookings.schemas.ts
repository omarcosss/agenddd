import { z } from 'zod';
import { idSchema, instantSchema } from '../../common/validation/schemas.js';
import type { PricingType, SchedulingMode } from '../services/service-modes.js';

/**
 * `quote_requested` and `quote_sent` hold nothing; `confirmed` holds the
 * slot or a place in the day's order capacity. The others are final.
 */
export const BOOKING_STATUSES = [
  'quote_requested',
  'quote_sent',
  'confirmed',
  'cancelled',
  'declined',
  'expired',
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

const notesSchema = z.string().trim().max(1000);

export const createBookingSchema = z.object({
  serviceId: idSchema,
  /** Required for a slot service; optional for an order. */
  resourceId: idSchema.optional(),
  /**
   * The start of a free slot, as `GET availability` returns them, or the
   * pickup time of an order, as `GET order-dates` returns them.
   */
  startsAt: instantSchema,
  /** What the client wants: flavours, sizes, how to deliver it. */
  clientNotes: notesSchema.optional(),
  /** Staff only: notes the client never sees. */
  internalNotes: notesSchema.optional(),
  /** Staff only: book on behalf of a member. Everyone else books for themselves. */
  clientId: idSchema.optional(),
});
export type CreateBookingDto = z.infer<typeof createBookingSchema>;

/** Multipart clients send the normal booking body as a `booking` text field. */
export const createBookingBodySchema = z.preprocess((body) => {
  if (
    body &&
    typeof body === 'object' &&
    'booking' in body &&
    typeof body.booking === 'string'
  ) {
    try {
      return JSON.parse(body.booking) as unknown;
    } catch {
      return undefined;
    }
  }
  return body;
}, createBookingSchema);

const quotePriceSchema = z.number().int().min(0).max(100_000_000);

export const createQuoteDraftSchema = createBookingSchema.extend({
  clientId: idSchema,
  priceCents: quotePriceSchema.optional(),
});
export type CreateQuoteDraftDto = z.infer<typeof createQuoteDraftSchema>;

export const rescheduleBookingSchema = z.object({
  startsAt: instantSchema,
  /** Move the booking to another resource that offers the same service. */
  resourceId: idSchema.optional(),
});
export type RescheduleBookingDto = z.infer<typeof rescheduleBookingSchema>;

export const cancelBookingSchema = z
  .object({ reason: notesSchema.optional() })
  .default({});
export type CancelBookingDto = z.infer<typeof cancelBookingSchema>;

/** The staff's answer to a request for a quote. Sending it again replaces it. */
export const sendQuoteSchema = z.object({
  /** Integer minor units, in the service's currency. */
  priceCents: quotePriceSchema,
  message: notesSchema.optional(),
  /** A new time or pickup date, when the requested one does not suit. */
  startsAt: instantSchema.optional(),
  /** Days the client has to accept. Defaults to the tenant's `quoteValidityDays`. */
  validityDays: z.number().int().min(1).max(90).optional(),
  replaceImages: z.boolean().optional(),
});
// Multipart clients send the existing quote body as the `quote` text field.
export const sendQuoteBodySchema = z.preprocess((body) => {
  if (
    body &&
    typeof body === 'object' &&
    'quote' in body &&
    typeof body.quote === 'string'
  ) {
    try {
      return JSON.parse(body.quote) as unknown;
    } catch {
      return undefined;
    }
  }
  return body;
}, sendQuoteSchema);

export type SendQuoteDto = z.infer<typeof sendQuoteSchema>;

export const declineSchema = z.object({
  /** Why, in a few words. Kept with the quote. */
  message: notesSchema.optional(),
});
export type DeclineDto = z.infer<typeof declineSchema>;

export const listBookingsQuerySchema = z.object({
  /** Bookings that end (or, for orders, start) after this instant. */
  from: instantSchema.optional(),
  /** Bookings that start before this instant. */
  to: instantSchema.optional(),
  status: z.enum(BOOKING_STATUSES).optional(),
  resourceId: idSchema.optional(),
  /** Bookings of one client. Narrows what the caller may see, never widens it. */
  clientId: idSchema.optional(),
  /** By start. `desc` lists the newest first, as a history reads. */
  order: z.enum(['asc', 'desc']).optional(),
  /** Booking ID or prefix, client name, or service name. */
  q: z.string().trim().max(100).optional(),
});
export type ListBookingsQuery = z.infer<typeof listBookingsQuerySchema>;

/** A price and message sent by the staff, or only the reason they declined a request. */
export interface QuoteResponse {
  message: string | null;
  /** ISO 8601, UTC; `null` when the request was declined without a quote. */
  quotedAt: string | null;
  expiresAt: string | null;
  imageCount: number;
}

export interface BookingResponse {
  id: string;
  status: BookingStatus;
  mode: SchedulingMode;
  /** ISO 8601, UTC. For an order, the pickup or delivery time. */
  startsAt: string;
  /** `null` for an order. */
  endsAt: string | null;
  /** Zone to display the times in: the resource's, or the tenant's. */
  timezone: string;
  cancelledAt: string | null;
  /** Captured at cancellation time; older cancellations have no recorded actor. */
  cancelledBy: { id: string; name: string } | null;
  cancellationReason: string | null;
  /** Copied when booked, or set by the quote; `null` while a quote is pending. */
  priceCents: number | null;
  currency: string;
  clientNotes: string | null;
  /** Client supplied images to help the business understand a quote request. */
  referenceImageCount: number;
  /** Shown to the staff only; `null` for everyone else. */
  internalNotes: string | null;
  /** The staff's answer to a quote request, once sent. */
  quote: QuoteResponse | null;
  quoteDraft: boolean;
  service: {
    id: string;
    name: string;
    durationMinutes: number | null;
    schedulingMode: SchedulingMode;
    pricingType: PricingType;
  };
  /** `null` for an order without a resource. */
  resource: { id: string; name: string } | null;
  client: { id: string; name: string; email: string | null };
}
