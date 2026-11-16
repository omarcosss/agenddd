import { z } from 'zod';
import { idSchema, instantSchema } from '../../common/validation/schemas.js';

export const BOOKING_STATUSES = ['confirmed', 'cancelled'] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const createBookingSchema = z.object({
  serviceId: idSchema,
  resourceId: idSchema,
  /** Must be the start of a free slot, as `GET availability` returns them. */
  startsAt: instantSchema,
  /** Staff only: book on behalf of a member. Everyone else books for themselves. */
  clientId: idSchema.optional(),
});
export type CreateBookingDto = z.infer<typeof createBookingSchema>;

export const rescheduleBookingSchema = z.object({
  startsAt: instantSchema,
  /** Move the booking to another resource that offers the same service. */
  resourceId: idSchema.optional(),
});
export type RescheduleBookingDto = z.infer<typeof rescheduleBookingSchema>;

export const listBookingsQuerySchema = z.object({
  /** Bookings that end after this instant. */
  from: instantSchema.optional(),
  /** Bookings that start before this instant. */
  to: instantSchema.optional(),
  status: z.enum(BOOKING_STATUSES).optional(),
  resourceId: idSchema.optional(),
});
export type ListBookingsQuery = z.infer<typeof listBookingsQuerySchema>;

export interface BookingResponse {
  id: string;
  status: BookingStatus;
  /** ISO 8601, UTC. */
  startsAt: string;
  endsAt: string;
  /** Zone to display the times in: the resource's, or the tenant's. */
  timezone: string;
  cancelledAt: string | null;
  service: {
    id: string;
    name: string;
    durationMinutes: number;
    priceCents: number;
    currency: string;
  };
  resource: { id: string; name: string };
  client: { id: string; name: string; email: string | null };
}
