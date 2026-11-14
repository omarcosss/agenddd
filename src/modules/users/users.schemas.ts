import { z } from 'zod';
import {
  localeSchema,
  timezoneSchema,
} from '../../common/validation/schemas.js';
import type { Role } from '../tenants/tenants.schemas.js';

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    locale: localeSchema.nullable(),
    timezone: timezoneSchema.nullable(),
  })
  .partial();
export type UpdateProfileDto = z.infer<typeof updateProfileSchema>;

/** A user as the API returns it. The password hash never leaves the data layer. */
export interface UserResponse {
  id: string;
  email: string;
  name: string;
  locale: string | null;
  timezone: string | null;
}

export interface MembershipSummary {
  role: Role;
  tenant: { id: string; slug: string; name: string };
}

export interface MeResponse {
  user: UserResponse;
  memberships: MembershipSummary[];
}
