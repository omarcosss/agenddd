import { Suspense } from 'react';
import { getFormatter, getLocale, getTranslations } from 'next-intl/server';
import { PageHeader } from '@/components/layout/PageHeader';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { ShareLink } from '@/components/ui/ShareLink';
import { api, ApiError } from '@/lib/api';
import { timeZoneLabel } from '@/lib/time-zone-labels';
import { addDays, todayIn, zonedDateTimeToIso } from '@/lib/time';
import { getTenant } from '@/lib/api/loaders';
import { publicPageUrl } from '@/lib/public-url';
import { DashboardAgenda } from './DashboardAgenda';
import { Icon } from '@/components/ui/Icon';
import { isStaff } from '@/lib/auth/staff';
import { ClientHome } from './ClientHome';
import { DashboardDetails } from './DaySummary';

export default async function TenantOverviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ tenantSlug: string }>;
  searchParams: Promise<{ service?: string }>;
}) {
  const { tenantSlug } = await params;
  const t = await getTranslations('tenant');
  const tDashboard = await getTranslations('dashboard');
  const format = await getFormatter();
  const locale = await getLocale();
  const tNav = await getTranslations('nav');
  const tenant = await getTenant(tenantSlug);
  if (!isStaff(tenant.role)) {
    return <ClientHome tenant={tenant} />;
  }
  const { service } = await searchParams;
  const now = new Date();
  const today = todayIn(tenant.timezone, now);
  const dayStart = zonedDateTimeToIso(`${today}T00:00`, tenant.timezone);
  const dayEnd = zonedDateTimeToIso(
    `${addDays(today, 1)}T00:00`,
    tenant.timezone,
  );
  const base = `/t/${tenant.slug}`;
  const details = api.dashboard
    .summary(tenant.slug, {
      date: today,
      narrative: false,
      week: true,
    })
    .catch((error: unknown) => {
      if (error instanceof ApiError) return null;
      throw error;
    });
  const [bookings, { user }, shareUrl] = await Promise.all([
    api.bookings.list(tenant.slug, {
      // Orders have no end time and the list uses an exclusive lower bound.
      from: new Date(Date.parse(dayStart) - 1).toISOString(),
      to: dayEnd,
      status: 'confirmed',
    }),
    api.me.get(),
    tenant.publicPageEnabled
      ? publicPageUrl(tenant.slug, tenant.defaultLocale)
      : null,
  ]);
  const orders = bookings.filter(
    (booking) => booking.mode === 'order' && booking.startsAt >= dayStart,
  );
  const agenda = bookings.filter(
    (booking) =>
      booking.mode === 'slot' &&
      booking.endsAt !== null &&
      booking.endsAt > dayStart,
  );
  const agendaView = (
    <DashboardAgenda
      slug={tenant.slug}
      today={today}
      timezone={tenant.timezone}
      now={now}
      bookings={agenda}
    />
  );
  const hour = Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone: tenant.timezone,
      hour: 'numeric',
      hourCycle: 'h23',
    }).format(now),
  );
  const greeting = t(
    hour < 12
      ? 'greetingMorning'
      : hour < 18
        ? 'greetingAfternoon'
        : 'greetingEvening',
    { name: user.name.split(/\s+/)[0] ?? user.name },
  );
  return (
    <>
      <PageHeader
        title={greeting}
        description={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-2">
              <Icon name="calendar" size="sm" />
              {format.dateTime(new Date(dayStart), {
                dateStyle: 'full',
                timeZone: tenant.timezone,
              })}
            </span>
            <span className="inline-flex items-center gap-2">
              <Icon name="clock" size="sm" />
              {timeZoneLabel(tenant.timezone, locale)}
            </span>
          </span>
        }
        actions={
          <>
            {shareUrl ? (
              <ShareLink compact url={shareUrl} title={tenant.name} />
            ) : null}
            <ButtonLink href={`${base}/bookings/new`} iconStart="plus">
              {tNav('newBooking')}
            </ButtonLink>
          </>
        }
      />
      <Suspense
        fallback={
          <div className="rounded-lg border border-line p-5 sm:p-6">
            {agendaView}
            <p className="mt-4 text-label text-ink-muted" role="status">
              {tDashboard('loading')}
            </p>
          </div>
        }
      >
        <DashboardDetails
          tenant={tenant}
          agenda={agendaView}
          today={today}
          dayEnd={dayEnd}
          orders={orders}
          selectedService={service}
          summary={details}
        />
      </Suspense>
    </>
  );
}
