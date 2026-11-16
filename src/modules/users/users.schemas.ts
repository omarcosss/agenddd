import { z } from 'zod';
import {
  localeSchema,
  timezoneSchema,
} from '../../common/validation/schemas.js';
import { birthDateSchema } from './birth-date.js';
import type { Role } from '../tenants/tenants.schemas.js';

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    birthDate: birthDateSchema,
    locale: localeSchema.nullable(),
    timezone: timezoneSchema.nullable(),
  })
  .partial();
export type UpdateProfileDto = z.infer<typeof updateProfileSchema>;

/** A user as the API returns it. The password hash never leaves the data layer. */
export interface UserResponse {
  id: string;
  /** `null` for someone who only signs in by phone. */
  email: string | null;
  /** E.164; `null` until a number is verified. */
  phone: string | null;
  /** Empty until the profile is completed. */
  name: string;
  /** `YYYY-MM-DD`. */
  birthDate: string | null;
  /** Whether name and date of birth are filled in. Asked once, after the first sign-in. */
  profileComplete: boolean;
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
