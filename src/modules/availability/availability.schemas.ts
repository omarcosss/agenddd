import { z } from 'zod';
import { idSchema, localDateSchema } from '../../common/validation/schemas.js';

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
