import { i18nIssueMessage } from '@nestjs/i18n';
import { z } from 'zod';
import { normalizePhone } from '../auth/phone.js';

/** Kept apart from the entities so the web app can import these types. */
export const CHANNEL_NAMES = ['email', 'sms', 'whatsapp'] as const;
export type ChannelName = (typeof CHANNEL_NAMES)[number];

/** The address written the way the channel stores it, or `null` when it is not one. */
export function normalizeAddress(
  channel: ChannelName,
  address: string,
): string | null {
  if (channel === 'email') {
    const email = address.trim().normalize('NFC').toLowerCase();
    return z.email().safeParse(email).success ? email : null;
  }
  return normalizePhone(address);
}

export const createDestinationSchema = z
  .object({
    channel: z.enum(CHANNEL_NAMES),
    /** An e-mail address, or a phone number for `sms` and `whatsapp` (+55 when it has no country code). */
    address: z.string().trim().min(1).max(254),
    /** A name for the owner to recognize it, e.g. "Recepção". */
    label: z.string().trim().max(80).nullable().optional(),
    active: z.boolean().optional(),
  })
  .superRefine((destination, context) => {
    if (normalizeAddress(destination.channel, destination.address) === null) {
      context.addIssue({
        code: 'custom',
        path: ['address'],
        message: i18nIssueMessage('validation.destinationAddress'),
      });
    }
  })
  .transform((destination) => ({
    ...destination,
    address: normalizeAddress(destination.channel, destination.address)!,
    label: destination.label || null,
  }));
export type CreateDestinationDto = z.infer<typeof createDestinationSchema>;

/** To change the address or the channel, remove the destination and add another. */
export const updateDestinationSchema = z.object({
  label: z.string().trim().max(80).nullable().optional(),
  active: z.boolean().optional(),
});
export type UpdateDestinationDto = z.infer<typeof updateDestinationSchema>;

export interface DestinationResponse {
  id: string;
  channel: ChannelName;
  address: string;
  label: string | null;
  active: boolean;
}

export const MIN_REMINDER_MINUTES = 60;
export const MAX_REMINDER_MINUTES = 10_080;
export const MAX_ACTIVE_REMINDERS = 3;

export const createReminderRuleSchema = z.object({
  /** Minutes before the booking: 60 (one hour) to 10080 (seven days). */
  offsetMinutes: z
    .number()
    .int()
    .min(MIN_REMINDER_MINUTES)
    .max(MAX_REMINDER_MINUTES),
  active: z.boolean().optional(),
});
export type CreateReminderRuleDto = z.infer<typeof createReminderRuleSchema>;

export const updateReminderRuleSchema = createReminderRuleSchema.partial();
export type UpdateReminderRuleDto = z.infer<typeof updateReminderRuleSchema>;

export interface ReminderRuleResponse {
  id: string;
  offsetMinutes: number;
  active: boolean;
}

export const notificationSettingsSchema = z.object({
  /** Channels tried for a client, in order; each at most once. */
  clientChannelPriority: z
    .array(z.enum(CHANNEL_NAMES))
    .min(1)
    .max(CHANNEL_NAMES.length)
    .refine(
      (channels) => new Set(channels).size === channels.length,
      i18nIssueMessage('validation.channelsUnique'),
    ),
});
export type NotificationSettingsDto = z.infer<
  typeof notificationSettingsSchema
>;

export interface NotificationSettingsResponse {
  clientChannelPriority: ChannelName[];
}
