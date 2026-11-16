import { getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/feedback/EmptyState';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { api } from '@/lib/api';
import { getTenant } from '@/lib/api/loaders';
import { addDays, todayIn } from '@/lib/time';
import { createBookingAction } from '../../actions';
import { BookingExtras } from '../../BookingExtras';
import { OrderPicker } from '../../OrderPicker';
import { SlotPicker } from '../../SlotPicker';

/** Days of pickup times shown at once for an order. */
const ORDER_DAYS = 14;

interface NewBookingPageProps {
  params: Promise<{ tenantSlug: string }>;
  searchParams: Promise<{ serviceId?: string; date?: string }>;
}

/**
 * Two steps on one URL: a GET form picks the service and the day (so the
 * result can be linked and reloaded), then the service decides the rest. A
 * slot offers the free slots of the day; an order the pickup times of two
 * weeks from that day; a service on a quote does the same, but asks for a
 * quote instead of booking.
 */
export default async function NewBookingPage({
  params,
  searchParams,
}: NewBookingPageProps) {
  const { tenantSlug } = await params;
  const query = await searchParams;
  const t = await getTranslations('bookings');
  const tenant = await getTenant(tenantSlug);
  const staff = tenant.role === 'owner' || tenant.role === 'staff';
  const services = (await api.services.list(tenant.slug)).filter(
    (service) => service.active,
  );
  const today = todayIn(tenant.timezone);
  const date = query.date ?? today;
  const service = services.find(
    (candidate) => candidate.id === query.serviceId,
  );

  if (services.length === 0) {
    return (
      <>
        <PageHeader title={t('newTitle')} />
        <EmptyState>{t('noServices')}</EmptyState>
      </>
    );
  }

  const quote = service?.pricingType === 'quote';
  const submitLabel = quote ? t('requestQuote') : t('book');
  const action = service
    ? createBookingAction.bind(null, tenant.slug, service.id)
    : null;
  const extras = (
    <BookingExtras
      notes={service?.schedulingMode === 'order' || quote}
      members={staff ? await api.members.list(tenant.slug) : undefined}
    />
  );

  let picker = null;
  if (service && action) {
    picker =
      service.schedulingMode === 'order' ? (
        <OrderPicker
          dates={await api.orderDates(tenant.slug, {
            serviceId: service.id,
            from: date,
            to: addDays(date, ORDER_DAYS - 1),
          })}
          action={action}
          submitLabel={submitLabel}
        >
          {extras}
        </OrderPicker>
      ) : (
        <SlotPicker
          availability={await api.availability.query(tenant.slug, {
            serviceId: service.id,
            date,
          })}
          action={action}
          submitLabel={submitLabel}
        >
          {extras}
        </SlotPicker>
      );
  }

  return (
    <>
      <PageHeader title={t('newTitle')} />
      <form method="get">
        <div data-field="serviceId">
          <label htmlFor="serviceId">{t('service')}</label>
          <select
            id="serviceId"
            name="serviceId"
            defaultValue={service?.id}
            required
          >
            {services.map((option) => (
              <option key={option.id} value={option.id}>
                {option.pricingType === 'quote'
                  ? t('serviceOnQuote', { service: option.name })
                  : option.name}
              </option>
            ))}
          </select>
        </div>
        <div data-field="date">
          <label htmlFor="date">{t('date')}</label>
          <input
            id="date"
            name="date"
            type="date"
            defaultValue={date}
            min={today}
            required
          />
        </div>
        <button type="submit">{t('findSlots')}</button>
      </form>
      {service ? (
        <Section
          title={
            service.schedulingMode === 'order'
              ? t('pickupTitle')
              : t('slotsTitle')
          }
        >
          {quote ? <p>{t('quoteHint')}</p> : null}
          {picker}
        </Section>
      ) : null}
    </>
  );
}
