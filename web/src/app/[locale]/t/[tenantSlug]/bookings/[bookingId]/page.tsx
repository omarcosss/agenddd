import { getTranslations } from 'next-intl/server';
import { DateTime } from '@/components/DateTime';
import { ActionForm } from '@/components/form/ActionForm';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { Money } from '@/components/Money';
import { api } from '@/lib/api';
import { getTenant, orNotFound } from '@/lib/api/loaders';
import { addDays, todayIn } from '@/lib/time';
import {
  acceptQuoteAction,
  cancelBookingAction,
  declineQuoteAction,
  rescheduleBookingAction,
} from '../../actions';
import { OrderPicker } from '../../OrderPicker';
import { QuoteForm } from '../../QuoteForm';
import { SlotPicker } from '../../SlotPicker';

const ORDER_DAYS = 14;

interface BookingPageProps {
  params: Promise<{ tenantSlug: string; bookingId: string }>;
  searchParams: Promise<{ date?: string }>;
}

export default async function BookingPage({
  params,
  searchParams,
}: BookingPageProps) {
  const { tenantSlug, bookingId } = await params;
  const { date } = await searchParams;
  const t = await getTranslations('bookings');
  const tQuotes = await getTranslations('quotes');
  const tCommon = await getTranslations('common');
  const tenant = await getTenant(tenantSlug);
  const booking = await orNotFound(api.bookings.get(tenant.slug, bookingId));
  const staff = tenant.role === 'owner' || tenant.role === 'staff';
  const me = (await api.me.get()).user;
  const mine = booking.client.id === me.id;
  const pendingQuote =
    booking.status === 'quote_requested' || booking.status === 'quote_sent';
  const future = new Date(booking.startsAt) > new Date();
  const changeable = booking.status === 'confirmed' && future;
  const today = todayIn(booking.timezone);
  const day = date ?? today;
  const quoteExpired =
    booking.quote?.expiresAt !== null &&
    booking.quote?.expiresAt !== undefined &&
    new Date(booking.quote.expiresAt) <= new Date();

  let rescheduler = null;
  if (changeable && date) {
    const action = rescheduleBookingAction.bind(null, tenant.slug, booking.id);
    rescheduler =
      booking.mode === 'order' ? (
        <OrderPicker
          dates={await api.orderDates(tenant.slug, {
            serviceId: booking.service.id,
            from: date,
            to: addDays(date, ORDER_DAYS - 1),
          })}
          action={action}
          submitLabel={t('reschedule')}
        />
      ) : booking.resource ? (
        <SlotPicker
          availability={await api.availability.query(tenant.slug, {
            serviceId: booking.service.id,
            resourceId: booking.resource.id,
            date,
          })}
          action={action}
          submitLabel={t('reschedule')}
        />
      ) : null;
  }

  return (
    <>
      <PageHeader title={t('detailTitle')} />
      <dl data-status={booking.status} data-mode={booking.mode}>
        <dt>{tCommon('status')}</dt>
        <dd>{t(`statuses.${booking.status}`)}</dd>
        <dt>{t('mode')}</dt>
        <dd>{t(`modes.${booking.mode}`)}</dd>
        <dt>{booking.mode === 'order' ? t('pickup') : t('when')}</dt>
        <dd>
          <DateTime value={booking.startsAt} timeZone={booking.timezone} />
        </dd>
        <dt>{t('service')}</dt>
        <dd>{booking.service.name}</dd>
        {booking.resource ? (
          <>
            <dt>{t('resource')}</dt>
            <dd>{booking.resource.name}</dd>
          </>
        ) : null}
        <dt>{t('client')}</dt>
        <dd>{booking.client.name}</dd>
        <dt>{t('price')}</dt>
        <dd>
          {booking.priceCents === null ? (
            t('priceToQuote')
          ) : (
            <Money cents={booking.priceCents} currency={booking.currency} />
          )}
        </dd>
        {booking.clientNotes ? (
          <>
            <dt>{t('clientNotes')}</dt>
            <dd>{booking.clientNotes}</dd>
          </>
        ) : null}
        {booking.internalNotes ? (
          <>
            <dt>{t('internalNotes')}</dt>
            <dd>{booking.internalNotes}</dd>
          </>
        ) : null}
        {booking.quote?.message ? (
          <>
            <dt>{tQuotes('message')}</dt>
            <dd>{booking.quote.message}</dd>
          </>
        ) : null}
        {booking.status === 'quote_sent' && booking.quote?.expiresAt ? (
          <>
            <dt>{tQuotes('validUntil')}</dt>
            <dd>
              <DateTime
                value={booking.quote.expiresAt}
                timeZone={booking.timezone}
              />
            </dd>
          </>
        ) : null}
        {booking.cancelledAt ? (
          <>
            <dt>{t('cancelledAt')}</dt>
            <dd>
              <DateTime
                value={booking.cancelledAt}
                timeZone={booking.timezone}
              />
            </dd>
          </>
        ) : null}
      </dl>

      {mine && booking.status === 'quote_sent' && !quoteExpired ? (
        <Section title={tQuotes('answerTitle')}>
          <p>{tQuotes('answerHint')}</p>
          <ActionForm
            action={acceptQuoteAction.bind(null, tenant.slug, booking.id)}
            submitLabel={tQuotes('accept')}
          />
          <ActionForm
            action={declineQuoteAction.bind(null, tenant.slug, booking.id)}
            submitLabel={tQuotes('refuse')}
          />
        </Section>
      ) : null}

      {staff && pendingQuote ? (
        <Section title={tQuotes('formTitle')}>
          <QuoteForm slug={tenant.slug} booking={booking} />
        </Section>
      ) : null}

      {changeable ? (
        <Section title={t('rescheduleTitle')}>
          <form method="get">
            <div data-field="date">
              <label htmlFor="date">{t('date')}</label>
              <input
                id="date"
                name="date"
                type="date"
                defaultValue={day}
                min={today}
                required
              />
            </div>
            <button type="submit">{t('findSlots')}</button>
          </form>
          {rescheduler}
        </Section>
      ) : null}

      {changeable || pendingQuote ? (
        <Section title={pendingQuote ? t('withdrawTitle') : t('cancelTitle')}>
          <p>{pendingQuote ? t('withdrawHint') : t('cancelHint')}</p>
          <ActionForm
            action={cancelBookingAction.bind(null, tenant.slug, booking.id)}
            submitLabel={pendingQuote ? t('withdraw') : t('cancel')}
          />
        </Section>
      ) : null}
    </>
  );
}
