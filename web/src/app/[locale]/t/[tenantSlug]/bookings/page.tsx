import { getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/feedback/EmptyState';
import { PageHeader } from '@/components/layout/PageHeader';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { Link } from '@/i18n/navigation';
import { api } from '@/lib/api';
import { requireStaff } from '@/lib/auth/staff';
import { BookingsList } from '../BookingsList';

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
  const tenant = await requireStaff(tenantSlug);
  const base = `/t/${tenant.slug}/bookings`;
  const bookings = await api.bookings.list(
    tenant.slug,
    showAll ? {} : { from: new Date().toISOString(), status: 'confirmed' },
  );

  return (
    <>
      <PageHeader
        title={t('title')}
        description={showAll ? tTenant('allBookings') : tTenant('upcoming')}
        actions={
          <ButtonLink href={`${base}/new`} iconStart="plus">
            {tNav('newBooking')}
          </ButtonLink>
        }
      />
      <nav aria-label={t('filterLabel')}>
        <ul className="inline-flex h-11 gap-1 rounded-md bg-card p-1">
          <li>
            <Link
              href={base}
              className="inline-flex h-full items-center whitespace-nowrap rounded-sm px-4 text-label font-medium text-ink-muted no-underline transition-colors duration-150 hover:text-ink aria-[current=page]:bg-page aria-[current=page]:text-ink"
              aria-current={showAll ? undefined : 'page'}
              title={t('showUpcoming')}
            >
              {t('filterUpcoming')}
            </Link>
          </li>
          <li>
            <Link
              href={`${base}?all=1`}
              className="inline-flex h-full items-center whitespace-nowrap rounded-sm px-4 text-label font-medium text-ink-muted no-underline transition-colors duration-150 hover:text-ink aria-[current=page]:bg-page aria-[current=page]:text-ink"
              aria-current={showAll ? 'page' : undefined}
              title={t('showAll')}
            >
              {t('filterAll')}
            </Link>
          </li>
        </ul>
      </nav>
      {bookings.length === 0 ? (
        <EmptyState
          action={
            <ButtonLink
              href={`${base}/new`}
              variant="secondary"
              iconStart="plus"
            >
              {tNav('newBooking')}
            </ButtonLink>
          }
        >
          {t('empty')}
        </EmptyState>
      ) : (
        <BookingsList slug={tenant.slug} bookings={bookings} showClient />
      )}
    </>
  );
}
