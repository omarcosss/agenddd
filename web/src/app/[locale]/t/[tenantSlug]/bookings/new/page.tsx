import { getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/feedback/EmptyState';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { api } from '@/lib/api';
import { getTenant } from '@/lib/api/loaders';
import { todayIn } from '@/lib/time';
import { createBookingAction } from '../../actions';
import { SlotPicker } from '../../SlotPicker';

interface NewBookingPageProps {
  params: Promise<{ tenantSlug: string }>;
  searchParams: Promise<{ serviceId?: string; date?: string }>;
}

/**
 * Two steps on one URL: a GET form picks the service and the day (so the
 * result can be linked and reloaded), then the free slots are offered.
 */
export default async function NewBookingPage({
  params,
  searchParams,
}: NewBookingPageProps) {
  const { tenantSlug } = await params;
  const query = await searchParams;
  const t = await getTranslations('bookings');
  const tenant = await getTenant(tenantSlug);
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
  const availability = service
    ? await api.availability.query(tenant.slug, { serviceId: service.id, date })
    : null;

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
                {option.name}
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
      {service && availability ? (
        <Section title={t('slotsTitle')}>
          <SlotPicker
            availability={availability}
            action={createBookingAction.bind(null, tenant.slug, service.id)}
            submitLabel={t('book')}
          />
        </Section>
      ) : null}
    </>
  );
}
