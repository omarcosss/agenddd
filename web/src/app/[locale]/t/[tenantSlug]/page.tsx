import { getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/feedback/EmptyState';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { ShareLink } from '@/components/ui/ShareLink';
import { api } from '@/lib/api';
import { getTenant } from '@/lib/api/loaders';
import { publicPageUrl } from '@/lib/public-url';
import { BookingsList } from './BookingsList';
import { isStaff } from '@/lib/auth/staff';
import { ClientHome } from './ClientHome';
import { DaySummary } from './DaySummary';

export default async function TenantOverviewPage({
  params,
}: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const { tenantSlug } = await params;
  const t = await getTranslations('tenant');
  const tBookings = await getTranslations('bookings');
  const tNav = await getTranslations('nav');
  const tenant = await getTenant(tenantSlug);
  if (!isStaff(tenant.role)) {
    return <ClientHome tenant={tenant} />;
  }
  const staff = true;
  const upcoming = await api.bookings.list(tenant.slug, {
    from: new Date().toISOString(),
    status: 'confirmed',
  });
  const { user } = await api.me.get();
  const base = `/t/${tenant.slug}`;
  const hour = Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone: tenant.timezone,
      hour: 'numeric',
      hourCycle: 'h23',
    }).format(new Date()),
  );
  const greeting = t(
    hour < 12
      ? 'greetingMorning'
      : hour < 18
        ? 'greetingAfternoon'
        : 'greetingEvening',
    { name: user.name.split(/\s+/)[0] ?? user.name },
  );
  // Without a public page, clients book through the staff only.
  const canBook = staff || tenant.publicPageEnabled;
  const newBooking = (variant?: 'secondary') =>
    canBook ? (
      <ButtonLink
        href={`${base}/bookings/new`}
        variant={variant}
        iconStart="plus"
      >
        {tNav('newBooking')}
      </ButtonLink>
    ) : undefined;

  return (
    <>
      <PageHeader
        title={greeting}
        actions={
          <>
            {staff && tenant.publicPageEnabled ? (
              <ShareLink
                compact
                url={await publicPageUrl(tenant.slug, tenant.defaultLocale)}
                title={tenant.name}
              />
            ) : null}
            {newBooking()}
          </>
        }
      />
      <Section
        title={t('upcoming')}
        variant="plain"
        actions={
          upcoming.length > 0 ? (
            <ButtonLink
              href={`${base}/bookings`}
              variant="ghost"
              size="sm"
              iconEnd="arrow-right"
            >
              {tNav('bookings')}
            </ButtonLink>
          ) : null
        }
      >
        {upcoming.length === 0 ? (
          <EmptyState action={newBooking('secondary')}>
            {tBookings('empty')}
          </EmptyState>
        ) : (
          <BookingsList
            slug={tenant.slug}
            bookings={upcoming.slice(0, 5)}
            showClient={staff}
          />
        )}
      </Section>
      {staff ? <DaySummary slug={tenant.slug} /> : null}
    </>
  );
}
