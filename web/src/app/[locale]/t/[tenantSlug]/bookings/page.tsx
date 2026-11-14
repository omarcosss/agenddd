import { getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/feedback/EmptyState';
import { PageHeader } from '@/components/layout/PageHeader';
import { Link } from '@/i18n/navigation';
import { api } from '@/lib/api';
import { getTenant } from '@/lib/api/loaders';
import { BookingsTable } from '../BookingsTable';

interface BookingsPageProps {
  params: Promise<{ tenantSlug: string }>;
  searchParams: Promise<{ all?: string }>;
}

export default async function BookingsPage({
  params,
  searchParams,
}: BookingsPageProps) {
  const { tenantSlug } = await params;
  const showAll = (await searchParams).all === '1';
  const t = await getTranslations('bookings');
  const tTenant = await getTranslations('tenant');
  const tNav = await getTranslations('nav');
  const tenant = await getTenant(tenantSlug);
  const base = `/t/${tenant.slug}/bookings`;
  const bookings = await api.bookings.list(
    tenant.slug,
    showAll ? {} : { from: new Date().toISOString(), status: 'confirmed' },
  );

  return (
    <>
      <PageHeader
        title={t('title')}
        actions={
          <>
            <Link href={`${base}/new`}>{tNav('newBooking')}</Link>{' '}
            <Link href={showAll ? base : `${base}?all=1`}>
              {showAll ? t('showUpcoming') : t('showAll')}
            </Link>
          </>
        }
      />
      {bookings.length === 0 ? (
        <EmptyState
          action={<Link href={`${base}/new`}>{tNav('newBooking')}</Link>}
        >
          {t('empty')}
        </EmptyState>
      ) : (
        <BookingsTable
          slug={tenant.slug}
          bookings={bookings}
          caption={showAll ? tTenant('allBookings') : tTenant('upcoming')}
        />
      )}
    </>
  );
}
