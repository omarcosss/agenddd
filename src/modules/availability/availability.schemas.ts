import { i18nIssueMessage } from '@nestjs/i18n';
import { z } from 'zod';
import { idSchema, localDateSchema } from '../../common/validation/schemas.js';
import { daysBetween, MAX_ORDER_DATE_RANGE_DAYS } from './order-dates.js';

export const availabilityQuerySchema = z.object({
  serviceId: idSchema,
  /** Limit the answer to one resource; otherwise every eligible one. */
  resourceId: idSchema.optional(),
  /** First local day, `YYYY-MM-DD`, in each resource's time zone. */
  date: localDateSchema,
  days: z.coerce.number().int().min(1).max(31).default(1),
});
export type AvailabilityQuery = z.infer<typeof availabilityQuerySchema>;

export interface SlotResponse {
  /** ISO 8601, UTC. */
  startsAt: string;
  endsAt: string;
}

export interface ResourceAvailabilityResponse {
  resourceId: string;
  resourceName: string;
  /** Zone the resource's hours are written in; use it to display the slots. */
  timezone: string;
  slots: SlotResponse[];
}

export interface AvailabilityResponse {
  serviceId: string;
  date: string;
  days: number;
  resources: ResourceAvailabilityResponse[];
}

export const orderDatesQuerySchema = z
  .object({
    serviceId: idSchema,
    /** First local day, `YYYY-MM-DD`, in the tenant's time zone. */
    from: localDateSchema,
    /** Last local day, included. At most 62 days after `from`. */
    to: localDateSchema,
  })
  .refine(
    ({ from, to }) => {
      const days = daysBetween(from, to);
      return days >= 1 && days <= MAX_ORDER_DATE_RANGE_DAYS;
    },
    { path: ['to'], message: i18nIssueMessage('validation.dateRange') },
  );
export type OrderDatesQuery = z.infer<typeof orderDatesQuerySchema>;

export interface OrderDateResponse {
  /** Local day of the tenant, `YYYY-MM-DD`. */
  date: string;
  /** Orders the day still takes; `null` when there is no limit. */
  remaining: number | null;
  /** ISO 8601, UTC. Empty when the day is full. */
  pickupTimes: string[];
}

export interface OrderDatesResponse {
  serviceId: string;
  /** The tenant's zone: show the dates and times in it. */
  timezone: string;
  dates: OrderDateResponse[];
}
