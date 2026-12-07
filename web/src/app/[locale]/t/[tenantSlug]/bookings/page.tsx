import { getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/feedback/EmptyState';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/Alert';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { api } from '@/lib/api';
import { requireStaff } from '@/lib/auth/staff';
import { filterQuery, periodQuery, readFilters } from '@/lib/booking/filters';
import { BookingsList } from '../BookingsList';
import { BookingFilters } from './BookingFilters';

/** The most bookings the API answers with. */
const LIST_LIMIT = 500;

interface BookingsPageProps {
  params: Promise<{ tenantSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function BookingsPage({
  params,
  searchParams,
}: BookingsPageProps) {
  const { tenantSlug } = await params;
  const asked = readFilters(await searchParams);
  const t = await getTranslations('bookings');
  const tNav = await getTranslations('nav');
  const tenant = await requireStaff(tenantSlug);
  const base = `/t/${tenant.slug}/bookings`;
  const [resources, members] = await Promise.all([
    api.resources.list(tenant.slug),
    api.members.list(tenant.slug),
  ]);
  // An id from an old or edited link that means nothing here is dropped.
  const filters = {
    ...asked,
    resource: resources.some(({ id }) => id === asked.resource)
      ? asked.resource
      : '',
    client: members.some(({ userId }) => userId === asked.client)
      ? asked.client
      : '',
  };
  const bookings = await api.bookings.list(tenant.slug, {
    ...periodQuery(filters, tenant.timezone),
    status: filters.status === 'all' ? undefined : filters.status,
    resourceId: filters.resource || undefined,
    clientId: filters.client || undefined,
    q: filters.q || undefined,
  });
  const filtered = filterQuery(filters) !== '';

  return (
    <>
      <PageHeader
        title={t('title')}
        actions={
          <ButtonLink href={`${base}/new`} iconStart="plus">
            {tNav('newBooking')}
          </ButtonLink>
        }
      />
      <BookingFilters
        path={base}
        filters={filters}
        resources={resources.map(({ id, name }) => ({ id, name }))}
        clients={members}
      />
      {bookings.length === LIST_LIMIT ? (
        <Alert tone="info">
          {t('filters.truncated', { count: LIST_LIMIT })}
        </Alert>
      ) : null}
      {bookings.length === 0 ? (
        <EmptyState
          action={
            <ButtonLink
              href={filtered ? base : `${base}/new`}
              variant="secondary"
              iconStart={filtered ? 'x' : 'plus'}
            >
              {filtered ? t('filters.clear') : tNav('newBooking')}
            </ButtonLink>
          }
        >
          {filtered ? t('filters.noMatch') : t('empty')}
        </EmptyState>
      ) : (
        <BookingsList slug={tenant.slug} bookings={bookings} showClient />
      )}
    </>
  );
}
