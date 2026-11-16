import { z } from 'zod';
import { currencySchema, idSchema } from '../../common/validation/schemas.js';

export const createServiceSchema = z.object({
  name: z.string().trim().min(1).max(80),
  durationMinutes: z.number().int().min(5).max(1440),
  /** Integer minor units (cents). */
  priceCents: z.number().int().min(0).max(100_000_000),
  /** Defaults to the tenant's currency. */
  currency: currencySchema.optional(),
  active: z.boolean().optional(),
  /** Resources that can perform this service. */
  resourceIds: z.array(idSchema).max(200).default([]),
});
export type CreateServiceDto = z.infer<typeof createServiceSchema>;

export const updateServiceSchema = createServiceSchema
  .extend({ resourceIds: z.array(idSchema).max(200) })
  .partial();
export type UpdateServiceDto = z.infer<typeof updateServiceSchema>;

export interface ServiceResponse {
  id: string;
  name: string;
  /** `null` for an order, which has a production time instead. */
  durationMinutes: number | null;
  /** `null` for a quote without a reference price. */
  priceCents: number | null;
  currency: string;
  active: boolean;
  resourceIds: string[];
}

/** A service as it is being typed: nothing is required, nothing is rejected for being unusual. */
export const serviceHintsSchema = z.object({
  /** The service being edited, left out of the comparison with the others. */
  serviceId: idSchema.optional(),
  name: z.string().trim().max(80).optional(),
  durationMinutes: z.number().int().min(0).max(100_000).optional(),
  priceCents: z.number().int().min(0).max(1_000_000_000).optional(),
  resourceIds: z.array(idSchema).max(200).default([]),
});
export type ServiceHintsDto = z.infer<typeof serviceHintsSchema>;

/** A suggestion about one field. It never blocks saving and is never applied by itself. */
export interface ServiceHintResponse {
  type:
    | 'price_outlier'
    | 'duration_too_short'
    | 'duration_too_long'
    | 'duration_typical';
  field: 'priceCents' | 'durationMinutes';
  /** In the language of the request. */
  message: string;
}

export interface ServiceHintsResponse {
  hints: ServiceHintResponse[];
}
