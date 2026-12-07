import { timeZoneLabel } from '@/lib/time-zone-labels';
import { getFormatter, getLocale, getTranslations } from 'next-intl/server';
import { DateTime } from '@/components/DateTime';
import type { ReactNode } from 'react';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ActionForm } from '@/components/form/ActionForm';
import { TextAreaField } from '@/components/form/Field';
import { Breadcrumbs } from '@/components/layout/Breadcrumbs';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { Money } from '@/components/Money';
import { Alert } from '@/components/ui/Alert';
import { Badge, BOOKING_STATUS_TONES } from '@/components/ui/Badge';
import { Calendar } from '@/components/ui/Calendar';
import { FormDialog } from '@/components/ui/FormDialog';
import { DateTile } from '@/components/ui/BookingCard';
import { Icon } from '@/components/ui/Icon';
import { api } from '@/lib/api';
import { getTenant, orNotFound } from '@/lib/api/loaders';
import { isStaff } from '@/lib/auth/staff';
import { addDays, todayIn, validDate } from '@/lib/time';
import {
  acceptQuoteAction,
  cancelBookingAction,
  declineQuoteAction,
  rescheduleBookingAction,
} from '../../actions';
import { OrderPicker } from '../../OrderPicker';
import { QuoteForm } from '../../QuoteForm';
import { SlotPicker } from '../../SlotPicker';
import { BookingReference } from './BookingReference';
import { ConfirmationShare } from './ConfirmationShare';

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
  const date = validDate((await searchParams).date) ?? undefined;
  const t = await getTranslations('bookings');
  const tQuotes = await getTranslations('quotes');
  const tCommon = await getTranslations('common');
  const tNav = await getTranslations('nav');
  const format = await getFormatter();
  const tenant = await getTenant(tenantSlug);
  const booking = await orNotFound(api.bookings.get(tenant.slug, bookingId));
  const staff = isStaff(tenant.role);
  const me = (await api.me.get()).user;
  const mine = booking.client.id === me.id;
  const pendingQuote =
    booking.status === 'quote_requested' || booking.status === 'quote_sent';
  const future = new Date(booking.startsAt) > new Date();
  const changeable = booking.status === 'confirmed' && future;
  const today = todayIn(booking.timezone);
  const day = date && date >= today ? date : today;
  const quoteExpired =
    booking.quote?.expiresAt !== null &&
    booking.quote?.expiresAt !== undefined &&
    new Date(booking.quote.expiresAt) <= new Date();

  let rescheduler = null;
  if (changeable && date && date >= today) {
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

  const start = new Date(booking.startsAt);
  const timeZone = booking.timezone;
  const locale = await getLocale();
  const page = `/t/${tenant.slug}/bookings/${booking.id}`;
  const time = (instant: Date) =>
    format.dateTime(instant, { timeStyle: 'short', timeZone });
  const when = booking.endsAt
    ? `${time(start)} – ${time(new Date(booking.endsAt))}`
    : null;

  return (
    <>
      <PageHeader
        title={booking.service.name}
        actions={
          booking.status === 'confirmed' ? (
            <ConfirmationShare
              details={{
                title: t('confirmation.title'),
                service: booking.service.name,
                business: tenant.name,
                status: t('statuses.confirmed'),
                mode: t(`modes.${booking.mode}`),
                day: format.dateTime(start, { day: 'numeric', timeZone }),
                month: format
                  .dateTime(start, { month: 'short', timeZone })
                  .replace('.', ''),
                date: format.dateTime(start, { dateStyle: 'full', timeZone }),
                time: `${when ?? time(start)} · ${timeZoneLabel(timeZone, locale, { instant: start, showOffset: true })}`,
                fields: [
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
                  { label: t('bookingId'), value: booking.id },
                ],
              }}
            />
          ) : null
        }
        eyebrow={
          <Breadcrumbs
            items={[
              staff
                ? { label: tNav('overview'), href: `/t/${tenant.slug}` }
                : { label: tNav('myBookings'), href: `/t/${tenant.slug}` },
              ...(staff
                ? [
                    {
                      label: tNav('bookings'),
                      href: `/t/${tenant.slug}/bookings`,
                    },
                  ]
                : []),
              { label: booking.service.name },
            ]}
          />
        }
      />
      <section
        className="rounded-lg border border-line p-6 max-sm:p-5"
        aria-label={t('detailTitle')}
        data-status={booking.status}
        data-mode={booking.mode}
      >
        <div className="mb-6 flex items-center gap-5 border-b border-line pb-6">
          <DateTile instant={booking.startsAt} timeZone={timeZone} large />
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={BOOKING_STATUS_TONES[booking.status]} dot>
                {t(`statuses.${booking.status}`)}
              </Badge>
              <Badge tone="neutral">{t(`modes.${booking.mode}`)}</Badge>
            </div>
            <p className="text-title-lg font-semibold">
              <DateTime
                value={booking.startsAt}
                timeZone={timeZone}
                showTimeZone
              />
            </p>
            {booking.endsAt ? (
              <p className="flex flex-wrap items-center gap-2 text-ink-muted">
                <Icon name="clock" size="sm" />
                <span className="tabular-nums">{when}</span>
              </p>
            ) : null}
          </div>
        </div>
        <dl className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-x-6 gap-y-5 [&_dd]:[overflow-wrap:anywhere] [&_dt]:mb-1 [&_dt]:text-caption [&_dt]:font-medium [&_dt]:uppercase [&_dt]:text-ink-muted">
          <div className="col-span-full">
            <dt>{t('bookingId')}</dt>
            <dd>
              <BookingReference id={booking.id} />
            </dd>
          </div>
          <div>
            <dt>{t('service')}</dt>
            <dd>{booking.service.name}</dd>
          </div>
          {booking.resource ? (
            <div>
              <dt>{t('resource')}</dt>
              <dd>{booking.resource.name}</dd>
            </div>
          ) : null}
          {staff ? (
            <div>
              <dt>{t('client')}</dt>
              <dd>{booking.client.name}</dd>
            </div>
          ) : null}
          <div>
            <dt>{t('price')}</dt>
            <dd className="tabular-nums">
              {booking.priceCents === null ? (
                t('priceToQuote')
              ) : (
                <Money cents={booking.priceCents} currency={booking.currency} />
              )}
            </dd>
          </div>
          {booking.status === 'quote_sent' && booking.quote?.expiresAt ? (
            <div>
              <dt>{tQuotes('validUntil')}</dt>
              <dd>
                <DateTime value={booking.quote.expiresAt} timeZone={timeZone} />
              </dd>
            </div>
          ) : null}
          {booking.cancelledAt ? (
            <div>
              <dt>{t('cancelledAt')}</dt>
              <dd>
                <DateTime value={booking.cancelledAt} timeZone={timeZone} />
              </dd>
            </div>
          ) : null}
          {booking.cancelledBy ? (
            <div>
              <dt>{t('cancelledBy')}</dt>
              <dd>{booking.cancelledBy.name}</dd>
            </div>
          ) : null}
          {booking.cancellationReason ? (
            <div className="col-span-full">
              <dt>{t('cancellationReason')}</dt>
              <dd className="whitespace-pre-line rounded-md bg-page px-5 py-4 text-label">
                {booking.cancellationReason}
              </dd>
            </div>
          ) : null}
          {booking.clientNotes ? (
            <div className="col-span-full">
              <dt>{t('clientNotes')}</dt>
              <dd className="whitespace-pre-line rounded-md bg-page px-5 py-4 text-label">
                {booking.clientNotes}
              </dd>
            </div>
          ) : null}
          {staff && booking.internalNotes ? (
            <div className="col-span-full">
              <dt>{t('internalNotes')}</dt>
              <dd className="whitespace-pre-line rounded-md bg-page px-5 py-4 text-label">
                {booking.internalNotes}
              </dd>
            </div>
          ) : null}
          {booking.quote?.message ? (
            <div className="col-span-full">
              <dt>{tQuotes('message')}</dt>
              <dd className="whitespace-pre-line rounded-md bg-page px-5 py-4 text-label">
                {booking.quote.message}
              </dd>
            </div>
          ) : null}
        </dl>
      </section>

      {mine && booking.status === 'quote_sent' && !quoteExpired ? (
        <Section
          title={tQuotes('answerTitle')}
          description={tQuotes('answerHint')}
        >
          <div className="flex flex-wrap items-center gap-3">
            <ActionForm
              action={acceptQuoteAction.bind(null, tenant.slug, booking.id)}
              submitLabel={tQuotes('accept')}
              submitIcon="check"
            />
            <ActionForm
              action={declineQuoteAction.bind(null, tenant.slug, booking.id)}
              submitLabel={tQuotes('refuse')}
              submitVariant="secondary"
              confirm={{
                title: tQuotes('refuseConfirm'),
                body: tQuotes('refuseBody'),
              }}
            />
          </div>
        </Section>
      ) : null}

      {mine && booking.status === 'quote_sent' && quoteExpired ? (
        <Alert tone="warning">{tQuotes('expiredHint')}</Alert>
      ) : null}

      {staff && pendingQuote ? (
        <Section title={tQuotes('formTitle')}>
          <QuoteForm slug={tenant.slug} booking={booking} />
        </Section>
      ) : null}

      <div className="flex w-full gap-2 flex-wrap">
        {changeable ? (
          <div id="reschedule" className="flex">
            {/* A new time remounts it, closed: rescheduling redirects to this
              same page, which would otherwise leave it open. */}
            <FormDialog
              key={booking.startsAt}
              title={t('rescheduleTitle')}
              triggerLabel={t('reschedule')}
              triggerIcon="calendar"
              size="lg"
              defaultOpen={Boolean(date)}
            >
              {/* The modal is outside the page's container: it needs its own. */}
              <div className="@container">
                <div className="grid grid-cols-[minmax(0,380px)_minmax(0,1fr)] items-start gap-6 @max-[860px]:grid-cols-1 @max-[860px]:[&>*]:max-w-none">
                  <Calendar
                    selected={date ? day : undefined}
                    today={today}
                    max={
                      staff
                        ? undefined
                        : addDays(today, tenant.maxBookingAdvanceDays)
                    }
                    path={page}
                    label={tCommon('calendar.label')}
                  />
                  <div className="flex min-w-0 flex-col gap-5 rounded-lg bg-page p-6 max-sm:p-5">
                    {rescheduler ?? (
                      <EmptyStateHint>{t('pickDay')}</EmptyStateHint>
                    )}
                  </div>
                </div>
              </div>
            </FormDialog>
          </div>
        ) : null}

        {changeable || pendingQuote ? (
          <FormDialog
            title={pendingQuote ? t('withdrawConfirm') : t('cancelConfirm')}
            triggerLabel={pendingQuote ? t('withdraw') : t('cancel')}
            triggerVariant="danger"
            triggerIcon="x"
          >
            <p className="text-ink-muted">
              {pendingQuote ? t('withdrawHint') : t('cancelHint')}
            </p>
            <ActionForm
              action={cancelBookingAction.bind(null, tenant.slug, booking.id)}
              submitLabel={pendingQuote ? t('withdraw') : t('cancel')}
              submitVariant="danger"
              closeOnSuccess
            >
              <TextAreaField
                name="reason"
                label={t('cancellationReason')}
                hint={t('cancellationReasonHint')}
                rows={3}
                maxLength={1000}
              />
            </ActionForm>
          </FormDialog>
        ) : null}
      </div>
    </>
  );
}

/** What the reschedule panel says before a day is picked. */
function EmptyStateHint({ children }: { children: ReactNode }) {
  return (
    <EmptyState icon="calendar-days" compact>
      {children}
    </EmptyState>
  );
}
