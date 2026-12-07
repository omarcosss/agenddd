import { getLocale, getTranslations } from 'next-intl/server';
import { ActionForm } from '@/components/form/ActionForm';
import { Field, TextAreaField } from '@/components/form/Field';
import { timeZoneLabel } from '@/lib/time-zone-labels';
import type { BookingResponse } from '@/lib/api';
import { declineRequestAction, sendQuoteAction } from './actions';

/**
 * The staff's answer to a request for a quote: price, message, a new time
 * when the asked one does not suit, and how long it holds. A request not
 * quoted yet can also be turned down.
 */
export async function QuoteForm({
  slug,
  booking,
}: {
  slug: string;
  booking: BookingResponse;
}) {
  const t = await getTranslations('quotes');
  return (
    <>
      <ActionForm
        action={sendQuoteAction.bind(null, slug, booking.id, booking.timezone)}
        submitLabel={booking.status === 'quote_sent' ? t('resend') : t('send')}
        submitIcon="mail"
        columns={2}
        aria-label={`${t('send')}: ${booking.service.name}`}
      >
        <Field
          name="price"
          type="number"
          label={t('price')}
          hint={t('priceHint', { currency: booking.currency })}
          defaultValue={
            booking.priceCents === null
              ? ''
              : (booking.priceCents / 100).toFixed(2)
          }
          min={0}
          step="0.01"
          required
        />
        <TextAreaField
          name="message"
          label={t('message')}
          defaultValue={booking.quote?.message ?? ''}
          maxLength={1000}
          rows={3}
        />
        <Field
          name="startsAt"
          type="datetime-local"
          label={t('newDate')}
          hint={`${t('newDateHint')} ${timeZoneLabel(booking.timezone, await getLocale())}.`}
        />
        <Field
          name="validityDays"
          type="number"
          label={t('validityDays')}
          hint={t('validityDaysHint')}
          min={1}
          max={90}
        />
      </ActionForm>
      {booking.status === 'quote_requested' ? (
        <>
          <hr className="border-0 border-t border-line" />
          <ActionForm
            action={declineRequestAction.bind(null, slug, booking.id)}
            submitLabel={t('decline')}
            submitVariant="danger"
            layout="inline"
            aria-label={`${t('decline')}: ${booking.service.name}`}
            confirm={{ title: t('declineConfirm'), body: t('declineBody') }}
          >
            <Field name="message" label={t('declineReason')} maxLength={1000} />
          </ActionForm>
        </>
      ) : null}
    </>
  );
}
