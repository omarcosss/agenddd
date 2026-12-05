import { z } from 'zod';
import {
  currencySchema,
  localeSchema,
  slugSchema,
  timezoneSchema,
} from '../../common/validation/schemas.js';
import { phoneSchema } from '../auth/phone.js';
import {
  BUSINESS_DESCRIPTION_MAX_LENGTH,
  TONES_OF_VOICE,
  type ToneOfVoice,
} from '../messaging/tone.js';

export const ROLES = ['owner', 'staff', 'client'] as const;
export type Role = (typeof ROLES)[number];

/** Roles that run the business, as opposed to booking from it. */
export const STAFF_ROLES: readonly Role[] = ['owner', 'staff'];

export const createTenantSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: slugSchema,
  timezone: timezoneSchema,
  currency: currencySchema,
  defaultLocale: localeSchema,
  slotIntervalMinutes: z.number().int().min(5).max(1440).optional(),
  minBookingNoticeMinutes: z.number().int().min(0).max(43_200).optional(),
  maxBookingAdvanceDays: z.number().int().min(1).max(730).optional(),
  /** Confirmed orders taken per local day; `null` (the default) is no limit. */
  orderDailyCapacity: z.number().int().min(1).max(10_000).nullable().optional(),
  /** Days a quote stays open when the staff do not say. Defaults to 7. */
  quoteValidityDays: z.number().int().min(1).max(90).optional(),
  /** Voice of the generated messages. Defaults to `neutro`. */
  toneOfVoice: z.enum(TONES_OF_VOICE).optional(),
  /** What the business is, in the owner's words; `null` clears it. */
  businessDescription: z
    .string()
    .trim()
    .max(BUSINESS_DESCRIPTION_MAX_LENGTH)
    .transform((value) => value || null)
    .nullable()
    .optional(),
  /** Whether messages to clients use the tenant's own templates. */
  customMessagesEnabled: z.boolean().optional(),
  /** Whether the tenant has a public booking page. Defaults to on. */
  publicPageEnabled: z.boolean().optional(),
});
export type CreateTenantDto = z.infer<typeof createTenantSchema>;

export const updateTenantSchema = createTenantSchema
  .omit({ slug: true })
  .extend({ theme: z.record(z.string().max(40), z.string().max(200)) })
  .partial();
export type UpdateTenantDto = z.infer<typeof updateTenantSchema>;

export const addMemberSchema = z.object({
  email: z.email(),
  role: z.enum(ROLES),
});
export type AddMemberDto = z.infer<typeof addMemberSchema>;

export const updateMemberSchema = z.object({ role: z.enum(ROLES) });
export type UpdateMemberDto = z.infer<typeof updateMemberSchema>;

/** A customer the staff register on the spot, identified by the phone number. */
export const createClientSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: phoneSchema,
});
export type CreateClientDto = z.infer<typeof createClientSchema>;

export interface TenantResponse {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  currency: string;
  defaultLocale: string;
  theme: Record<string, string>;
  slotIntervalMinutes: number;
  minBookingNoticeMinutes: number;
  maxBookingAdvanceDays: number;
  orderDailyCapacity: number | null;
  quoteValidityDays: number;
  toneOfVoice: ToneOfVoice;
  businessDescription: string | null;
  customMessagesEnabled: boolean;
  publicPageEnabled: boolean;
}

/** A tenant, with the role the current user has in it (`null` for a visitor). */
export interface TenantWithRoleResponse extends TenantResponse {
  role: Role | null;
}

export interface MemberResponse {
  userId: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: Role;
}
