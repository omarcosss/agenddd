import { getTranslations } from 'next-intl/server';
import { DateTime } from '@/components/DateTime';
import { ActionForm } from '@/components/form/ActionForm';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { Money } from '@/components/Money';
import { api } from '@/lib/api';
import { getTenant, orNotFound } from '@/lib/api/loaders';
import { todayIn } from '@/lib/time';
import { cancelBookingAction, rescheduleBookingAction } from '../../actions';
import { SlotPicker } from '../../SlotPicker';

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
  const tCommon = await getTranslations('common');
  const tenant = await getTenant(tenantSlug);
  const booking = await orNotFound(api.bookings.get(tenant.slug, bookingId));
  const changeable =
    booking.status === 'confirmed' && new Date(booking.startsAt) > new Date();
  const today = todayIn(booking.timezone);
  const availability =
    changeable && date && booking.resource
      ? await api.availability.query(tenant.slug, {
          serviceId: booking.service.id,
          resourceId: booking.resource.id,
          date,
        })
      : null;

  return (
    <>
      <PageHeader title={t('detailTitle')} />
      <dl>
        <dt>{tCommon('status')}</dt>
        <dd>{t(`statuses.${booking.status}`)}</dd>
        <dt>{t('when')}</dt>
        <dd>
          <DateTime value={booking.startsAt} timeZone={booking.timezone} />
        </dd>
        <dt>{t('service')}</dt>
        <dd>{booking.service.name}</dd>
        <dt>{t('resource')}</dt>
        <dd>{booking.resource?.name}</dd>
        <dt>{t('client')}</dt>
        <dd>{booking.client.name}</dd>
        <dt>{t('price')}</dt>
        <dd>
          {booking.priceCents === null ? null : (
            <Money cents={booking.priceCents} currency={booking.currency} />
          )}
        </dd>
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

      {changeable ? (
        <>
          <Section title={t('rescheduleTitle')}>
            <form method="get">
              <div data-field="date">
                <label htmlFor="date">{t('date')}</label>
                <input
                  id="date"
                  name="date"
                  type="date"
                  defaultValue={date ?? today}
                  min={today}
                  required
                />
              </div>
              <button type="submit">{t('findSlots')}</button>
            </form>
            {availability ? (
              <SlotPicker
                availability={availability}
                action={rescheduleBookingAction.bind(
                  null,
                  tenant.slug,
                  booking.id,
                )}
                submitLabel={t('reschedule')}
              />
            ) : null}
          </Section>
          <Section title={t('cancelTitle')}>
            <p>{t('cancelHint')}</p>
            <ActionForm
              action={cancelBookingAction.bind(null, tenant.slug, booking.id)}
              submitLabel={t('cancel')}
            />
          </Section>
        </>
      ) : null}
    </>
  );
}
