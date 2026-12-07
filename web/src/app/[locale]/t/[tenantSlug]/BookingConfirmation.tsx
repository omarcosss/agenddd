import { getFormatter, getLocale, getTranslations } from 'next-intl/server';
import type { BookingResponse } from '@/lib/api';
import { timeZoneLabel } from '@/lib/time-zone-labels';
import { ConfirmationShare } from './bookings/[bookingId]/ConfirmationShare';

export async function BookingConfirmation({
  booking,
  business,
  quote = false,
}: {
  booking: BookingResponse;
  business: string;
  quote?: boolean;
}) {
  if (quote ? !booking.quote?.quotedAt : booking.status !== 'confirmed')
    return null;

  const [t, tQuotes, format, locale] = await Promise.all([
    getTranslations('bookings'),
    getTranslations('quotes'),
    getFormatter(),
    getLocale(),
  ]);
  const start = new Date(booking.startsAt);
  const timeZone = booking.timezone;
  const time = (instant: Date) =>
    format.dateTime(instant, { timeStyle: 'short', timeZone });
  const when = booking.endsAt
    ? `${time(start)} – ${time(new Date(booking.endsAt))}`
    : time(start);
  const fields = [
    { label: t('client'), value: booking.client.name },
    ...(booking.resource
      ? [{ label: t('resource'), value: booking.resource.name }]
      : []),
    {
      label: t('price'),
      value:
        booking.priceCents === null
          ? t('priceToQuote')
          : format.number(booking.priceCents / 100, {
              style: 'currency',
              currency: booking.currency,
            }),
    },
  ];
  if (quote && booking.quote?.expiresAt) {
    fields.push({
      label: tQuotes('validUntil'),
      value: format.dateTime(new Date(booking.quote.expiresAt), {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone,
      }),
    });
  }
  if (quote && booking.quote?.message) {
    fields.push({ label: tQuotes('message'), value: booking.quote.message });
  }
  fields.push({ label: t('bookingId'), value: booking.id });

  return (
    <ConfirmationShare
      quote={quote}
      details={{
        title: quote ? tQuotes('exportTitle') : t('confirmation.title'),
        service: booking.service.name,
        business,
        status: t(`statuses.${booking.status}`),
        statusTone: quote ? 'neutral' : undefined,
        mode: t(`modes.${booking.mode}`),
        day: format.dateTime(start, { day: 'numeric', timeZone }),
        month: format
          .dateTime(start, { month: 'short', timeZone })
          .replace('.', ''),
        date: format.dateTime(start, { dateStyle: 'full', timeZone }),
        time: `${when} · ${timeZoneLabel(timeZone, locale, { instant: start, showOffset: true })}`,
        fields,
      }}
    />
  );
}
