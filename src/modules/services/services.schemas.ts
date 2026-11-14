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
  durationMinutes: number;
  priceCents: number;
  currency: string;
  active: boolean;
  resourceIds: string[];
}
