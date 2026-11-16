import { renderTemplate } from '../messaging/template-rules.js';
import type { BookingNotification } from './notification-channel.js';

type Translate = (key: string, args?: Record<string, string>) => string;

/** The formatted values a message about a booking talks about. */
export function bookingValues(notification: BookingNotification) {
  const { locale, timeZone, startsAt } = notification;
  const format = (options: Intl.DateTimeFormatOptions, value = startsAt) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone }).format(value);
  const { priceCents, currency } = notification.service;
  return {
    when: format({ dateStyle: 'full', timeStyle: 'short' }),
    shortDate: format({ dateStyle: 'short' }),
    date: format({ dateStyle: 'long' }),
    time: format({ timeStyle: 'short' }),
    // RNF07: integer cents, formatted with the ISO currency code.
    price:
      priceCents === null
        ? null
        : new Intl.NumberFormat(locale, { style: 'currency', currency }).format(
            priceCents / 100,
          ),
    validUntil: notification.quoteExpiresAt
      ? format({ dateStyle: 'long' }, notification.quoteExpiresAt)
      : null,
  };
}

/**
 * The opening of the message: the tenant's own text, placeholders filled,
 * one paragraph per line; or the system's greeting and introduction.
 */
export function bookingParagraphs(
  notification: BookingNotification,
  t: Translate,
): string[] {
  if (!notification.template) {
    return [
      t('greeting', { name: notification.recipient.name }),
      t(`intro.${notification.kind}`),
    ];
  }
  const values = bookingValues(notification);
  return renderTemplate(notification.template, {
    cliente: notification.client.name,
    servico: notification.service.name,
    recurso: notification.resource?.name ?? '',
    data: values.date,
    hora: values.time,
    preco: values.price ?? '',
    validade: values.validUntil ?? '',
  })
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/** The labelled facts of the booking. Those without a value are left out. */
export function bookingRows(
  notification: BookingNotification,
  t: Translate,
): { label: string; value: string }[] {
  const values = bookingValues(notification);
  return [
    { label: t('label.business'), value: notification.tenant.name },
    { label: t('label.service'), value: notification.service.name },
    { label: t('label.resource'), value: notification.resource?.name },
    { label: t('label.client'), value: notification.client.name },
    { label: t('label.when'), value: values.when },
    { label: t('label.price'), value: values.price },
    { label: t('label.validUntil'), value: values.validUntil },
  ].filter((row): row is { label: string; value: string } =>
    Boolean(row.value),
  );
}

/** Longest SMS body sent: three concatenated segments of the GSM alphabet, give or take. */
export const SMS_MAX_LENGTH = 450;

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** The characters of a text as people see them: an emoji with its modifiers is one. */
export function graphemes(text: string): string[] {
  return Array.from(segmenter.segment(text), (part) => part.segment);
}

/**
 * Shortens text to `max` characters without splitting a character made of
 * several code units, cutting at the last space when there is one close by.
 */
export function truncateSafely(text: string, max = SMS_MAX_LENGTH): string {
  const characters = graphemes(text);
  if (characters.length <= max) {
    return text;
  }
  const cut = characters.slice(0, max - 1).join('');
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/** The message as plain text: what an SMS carries. */
export function bookingPlainText(
  notification: BookingNotification,
  t: Translate,
): string {
  const lines = [
    ...bookingParagraphs(notification, t),
    ...bookingRows(notification, t)
      .filter((row) => row.value !== notification.tenant.name)
      .map((row) => `${row.label}: ${row.value}`),
    notification.tenant.name,
  ];
  return truncateSafely(lines.join('\n'));
}
