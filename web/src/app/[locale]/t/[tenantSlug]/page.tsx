import { getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/feedback/EmptyState';
import { PageHeader } from '@/components/layout/PageHeader';
import { Link } from '@/i18n/navigation';
import { api } from '@/lib/api';
import { getTenant } from '@/lib/api/loaders';
import { BookingsTable } from './BookingsTable';
import { DaySummary } from './DaySummary';

export default async function TenantOverviewPage({
  params,
}: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const { tenantSlug } = await params;
  const t = await getTranslations('tenant');
  const tBookings = await getTranslations('bookings');
  const tRoles = await getTranslations('roles');
  const tNav = await getTranslations('nav');
  const tenant = await getTenant(tenantSlug);
  const staff = tenant.role === 'owner' || tenant.role === 'staff';
  const upcoming = await api.bookings.list(tenant.slug, {
    from: new Date().toISOString(),
    status: 'confirmed',
  });

  return (
    <>
      <PageHeader
        title={tenant.name}
        description={t('yourRole', { role: tRoles(tenant.role ?? 'visitor') })}
        actions={
          <Link href={`/t/${tenant.slug}/bookings/new`}>
            {tNav('newBooking')}
          </Link>
        }
      />
      {staff ? <DaySummary slug={tenant.slug} /> : null}
      {upcoming.length === 0 ? (
        <EmptyState>{tBookings('empty')}</EmptyState>
      ) : (
        <BookingsTable
          slug={tenant.slug}
          bookings={upcoming.slice(0, 10)}
          caption={t('upcoming')}
        />
      )}
    </>
  );
}
