'use server';

import { getLocale } from 'next-intl/server';
import { redirect } from '@/i18n/navigation';
import { routing, type Locale } from '@/i18n/routing';
import { api } from '@/lib/api';
import {
  integer,
  messagingBody,
  runAction,
  text,
  type FormState,
} from '@/lib/forms';

const asLocale = (value: string): Locale =>
  routing.locales.find((locale) => locale === value) ?? routing.defaultLocale;

export async function createTenantAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    const tenant = await api.tenants.create({
      name: text(formData, 'name'),
      slug: text(formData, 'slug'),
      timezone: text(formData, 'timezone'),
      currency: text(formData, 'currency').toUpperCase(),
      defaultLocale: asLocale(text(formData, 'defaultLocale')),
      slotIntervalMinutes: integer(formData, 'slotIntervalMinutes'),
      minBookingNoticeMinutes: integer(formData, 'minBookingNoticeMinutes'),
      maxBookingAdvanceDays: integer(formData, 'maxBookingAdvanceDays'),
      orderDailyCapacity: text(formData, 'orderDailyCapacity')
        ? integer(formData, 'orderDailyCapacity')
        : null,
      quoteValidityDays: integer(formData, 'quoteValidityDays'),
      ...messagingBody(formData),
    });
    redirect({ href: `/t/${tenant.slug}`, locale: await getLocale() });
  });
}

/** Takes a client to a business by the address it gave them. */
export async function openTenantAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    const tenant = await api.tenants.get(text(formData, 'slug').toLowerCase());
    redirect({ href: `/t/${tenant.slug}`, locale: await getLocale() });
  });
}
