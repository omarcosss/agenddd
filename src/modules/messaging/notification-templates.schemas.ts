import { z } from 'zod';
import { localeSchema } from '../../common/validation/schemas.js';
import type { SupportedLocale } from '../../config/env.js';

/** Same values as `NOTIFICATION_KINDS`; repeated so this file stays free of entities. */
export const templateKindSchema = z.enum([
  'booking_confirmed',
  'booking_rescheduled',
  'booking_cancelled',
  'booking_reminder',
  'booking_quote_requested',
  'booking_quote_sent',
  'booking_quote_declined',
  'booking_quote_expired',
]);
export type TemplateKind = z.infer<typeof templateKindSchema>;

export const templateLocaleSchema = localeSchema;

export const saveTemplateSchema = z.object({
  body: z.string().trim().min(1).max(600),
});
export type SaveTemplateDto = z.infer<typeof saveTemplateSchema>;

/** One kind and language. `default`: no template of the tenant's own; the system's text is sent. */
export interface NotificationTemplateResponse {
  kind: TemplateKind;
  locale: SupportedLocale;
  source: 'ai' | 'manual' | 'default';
  body: string | null;
  generatedAt: string | null;
}
