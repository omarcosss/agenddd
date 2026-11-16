import { z } from 'zod';
import { timezoneSchema } from '../../common/validation/schemas.js';

export const createResourceSchema = z.object({
  /** Free text chosen by the tenant: "professional", "sala", "quadra". */
  type: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(80),
  /** `null` inherits the tenant's time zone. */
  timezone: timezoneSchema.nullable().optional(),
  active: z.boolean().optional(),
  /** `true` (the default): open when the establishment is. `false`: own working hours. */
  usesBusinessHours: z.boolean().optional(),
});
export type CreateResourceDto = z.infer<typeof createResourceSchema>;

export const updateResourceSchema = createResourceSchema.partial();
export type UpdateResourceDto = z.infer<typeof updateResourceSchema>;

export interface ResourceResponse {
  id: string;
  type: string;
  name: string;
  /** The resource's own zone, or `null` when it follows the tenant's. */
  timezone: string | null;
  active: boolean;
  /** Whether it opens with the establishment instead of on hours of its own. */
  usesBusinessHours: boolean;
}
