import type { ComponentProps, ReactNode } from 'react';
import { getFormatter, getTranslations } from 'next-intl/server';
import { TimeRange } from '@/components/TimeRange';
import { Section } from '@/components/layout/Section';
import { Alert } from '@/components/ui/Alert';
import { cx } from '@/components/ui/cx';
import { Icon, type IconName } from '@/components/ui/Icon';
import { cardStyles, tableStyles } from '@/components/ui/styles';
import { Link } from '@/i18n/navigation';
import {
  api,
  ApiError,
  type BookingResponse,
  type DashboardSummaryResponse,
} from '@/lib/api';
import type { getTenant } from '@/lib/api/loaders';
import { addDays } from '@/lib/time';
import { BookingsList } from './BookingsList';
import { AvailabilityFilter, SummaryRetry } from './DashboardControls';
import { DashboardOutlook } from './DashboardOutlook';

interface DashboardDetailsProps {
  tenant: Awaited<ReturnType<typeof getTenant>>;
  agenda: ReactNode;
  today: string;
  dayEnd: string;
  orders: BookingResponse[];
  selectedService?: string;
  summary: Promise<DashboardSummaryResponse | null>;
}

export async function DashboardDetails({
  tenant,
  agenda,
  today,
  dayEnd,
  orders,
  selectedService,
  summary,
}: DashboardDetailsProps) {
  const t = await getTranslations('dashboard');
  const format = await getFormatter();
  const { slug, timezone, orderDailyCapacity } = tenant;
  const base = `/t/${slug}`;
  const [result, services] = await Promise.all([
    summary,
    api.services.list(slug).catch((error: unknown) => {
      if (error instanceof ApiError) return null;
      throw error;
    }),
  ]);
  const stats = result?.stats;
  const slotServices =
    services?.filter(
      (service) => service.active && service.schedulingMode === 'slot',
    ) ?? [];
  const service =
    slotServices.find((candidate) => candidate.id === selectedService) ??
    slotServices[0];
  const showOrders =
    Boolean(
      services?.some(
        (candidate) => candidate.active && candidate.schedulingMode === 'order',
      ),
    ) ||
    orderDailyCapacity !== null ||
    orders.length > 0 ||
    Boolean(stats?.week?.some((day) => day.ordersDue > 0));
  const showAppointments =
    slotServices.length > 0 || Boolean(stats?.resources.length);

  const hours = (minutes: number) =>
    format.number(minutes / 60, { maximumFractionDigits: 2 });
  const bookedHours = (booked: number, scheduled: number) =>
    scheduled > 0
      ? t('bookedHours', { booked: hours(booked), scheduled: hours(scheduled) })
      : t('closed');
  const attention = [
    {
      href: `${base}/quotes#quotes-to-price`,
      icon: 'document',
      label: t('quotesToPrice'),
      count: stats?.quotesToPrice,
    },
    ...(showOrders
      ? [
          {
            href: {
              pathname: base,
              query: selectedService ? { service: selectedService } : undefined,
              hash: 'orders-due',
            },
            icon: 'shopping-bag' as const,
            label: t('ordersDueToday'),
            count: stats?.ordersDue ?? orders.length,
          },
        ]
      : []),
    {
      href: `${base}/quotes#awaiting-customer`,
      icon: 'user',
      label: t('awaitingCustomer'),
      count: stats ? stats.pendingQuotes - stats.quotesToPrice : undefined,
      muted: true,
    },
  ] satisfies {
    href: ComponentProps<typeof Link>['href'];
    icon: IconName;
    label: string;
    count?: number;
    muted?: boolean;
  }[];

  return (
    <>
      <div
        id="dashboard-summary"
        className={cx(
          cardStyles,
          'grid min-w-0 gap-6 @min-[800px]:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]',
        )}
      >
        <div className="flex min-w-0 flex-col gap-4">
          {agenda}
          {stats ? (
            <dl className="flex flex-wrap gap-x-5 gap-y-2 border-t border-line pt-3 text-label text-ink-muted [&_dd]:font-semibold [&_dd]:text-ink [&_dd]:tabular-nums">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <dt>{t('appointmentsLabel')}</dt>
                <dd>{stats.totalBookings - stats.ordersDue}</dd>
              </div>
              <div className="flex flex-wrap items-baseline gap-x-2">
                <dt>{t('cancellationsLabel')}</dt>
                <dd>
                  <Link
                    href={`${base}/bookings?period=today&status=cancelled`}
                    className="underline"
                  >
                    {stats.cancellations}
                  </Link>
                </dd>
              </div>
              {showAppointments && stats.scheduledMinutes > 0 ? (
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <dt>{t('occupancy')}</dt>
                  <dd>
                    {bookedHours(stats.bookedMinutes, stats.scheduledMinutes)}
                  </dd>
                </div>
              ) : null}
            </dl>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <Alert tone="neutral" role="status">
                {t('summaryUnavailable')}
              </Alert>
              <SummaryRetry />
            </div>
          )}
        </div>
        <Section
          title={t('attention')}
          variant="plain"
          className="border-t border-line pt-5 @min-[800px]:border-s @min-[800px]:border-t-0 @min-[800px]:pt-0 @min-[800px]:ps-6"
        >
          <ul className="divide-y divide-line">
            {attention.map(({ href, icon, label, count, muted }) => (
              <li key={icon}>
                <Link
                  href={href}
                  className="flex min-h-12 items-center gap-3 rounded-md px-2 py-2 text-ink hover:bg-card focus-visible:outline-2 focus-visible:outline-brand"
                >
                  <Icon name={icon} className="text-ink-muted" />
                  {count !== undefined ? (
                    <span
                      className={cx(
                        'shrink-0 min-w-5 text-title-lg font-semibold tabular-nums',
                        muted || count === 0
                          ? 'text-ink-muted'
                          : 'text-brand-ink',
                      )}
                    >
                      {count}
                    </span>
                  ) : null}
                  <span
                    className={cx(
                      'min-w-0 flex-1 text-label',
                      muted && 'text-ink-muted',
                    )}
                  >
                    {label}
                  </span>
                  <Icon
                    name="chevron-right"
                    size="sm"
                    className="text-ink-muted"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      </div>
      {stats?.week ? (
        <DashboardOutlook
          slug={slug}
          today={today}
          days={stats.week}
          showAppointments={showAppointments}
          showOrders={showOrders}
          orderDailyCapacity={orderDailyCapacity}
        />
      ) : null}
      {showAppointments || services === null ? (
        <Section id="availability" title={t('availability')}>
          {service ? (
            <AvailabilityFilter
              serviceId={service.id}
              options={slotServices.map((option) => ({
                value: option.id,
                label: option.name,
              }))}
            />
          ) : null}
          {services === null ? (
            <Alert tone="neutral">{t('availabilityUnavailable')}</Alert>
          ) : null}
          {service || stats?.resources.length ? (
            <ResourceAvailability
              slug={slug}
              date={today}
              dayEnd={dayEnd}
              timezone={timezone}
              serviceId={service?.id}
              resources={stats?.resources ?? []}
            />
          ) : null}
        </Section>
      ) : null}
      {showOrders ? (
        <Section id="orders-due" title={t('ordersDueToday')}>
          {orders.length > 0 ? (
            <BookingsList slug={slug} bookings={orders} showClient />
          ) : (
            <p className="text-ink-muted">{t('noOrders')}</p>
          )}
        </Section>
      ) : null}
    </>
  );
}

async function ResourceAvailability({
  slug,
  date,
  dayEnd,
  timezone,
  serviceId,
  resources,
}: {
  slug: string;
  date: string;
  dayEnd: string;
  timezone: string;
  serviceId?: string;
  resources: DashboardSummaryResponse['stats']['resources'];
}) {
  const t = await getTranslations('dashboard');
  const format = await getFormatter();
  // The API uses each resource's own zone. Include adjacent days and filter
  // the returned instants to the remainder of the business's day.
  const availability = serviceId
    ? await api.availability
        .query(slug, { serviceId, date: addDays(date, -2), days: 5 })
        .catch((error: unknown) => {
          if (error instanceof ApiError) return null;
          throw error;
        })
    : null;
  const rows = new Map(
    resources.map((resource) => [
      resource.resourceId,
      {
        name: resource.resourceName,
        scheduled: resource.scheduledMinutes,
        booked: resource.bookedMinutes,
      },
    ]),
  );
  const eligible = new Map(
    availability?.resources.map((resource) => [resource.resourceId, resource]),
  );
  const resourceIds = new Set([...rows.keys(), ...eligible.keys()]);
  const now = Date.now();
  const end = Date.parse(dayEnd);
  const hours = (minutes: number) =>
    format.number(minutes / 60, { maximumFractionDigits: 2 });

  return (
    <>
      {serviceId && !availability ? (
        <Alert tone="neutral">{t('availabilityUnavailable')}</Alert>
      ) : null}
      {resourceIds.size > 0 ? (
        <div className="overflow-x-auto">
          <table className={tableStyles}>
            <caption>{t('byResource')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('resource')}</th>
                {availability ? (
                  <th scope="col">{t('nextSlotToday')}</th>
                ) : null}
                {resources.length > 0 ? (
                  <th scope="col">{t('occupancy')}</th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {[...resourceIds].map((id) => {
                const row = rows.get(id);
                const resource = eligible.get(id);
                const next = resource?.slots.find(
                  (slot) =>
                    Date.parse(slot.startsAt) >= now &&
                    Date.parse(slot.startsAt) < end,
                );
                return (
                  <tr key={id}>
                    <th scope="row">{row?.name ?? resource?.resourceName}</th>
                    {availability ? (
                      <td>
                        {next ? (
                          <TimeRange
                            start={next.startsAt}
                            end={next.endsAt}
                            timeZone={timezone}
                            mode="time"
                          />
                        ) : (
                          t(
                            !resource
                              ? 'notOffered'
                              : row?.scheduled === 0
                                ? 'closed'
                                : 'noSlotsToday',
                          )
                        )}
                      </td>
                    ) : null}
                    {resources.length > 0 ? (
                      <td>
                        {row === undefined
                          ? '—'
                          : row.scheduled === 0
                            ? t('closed')
                            : t('bookedHours', {
                                booked: hours(row.booked),
                                scheduled: hours(row.scheduled),
                              })}
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : availability ? (
        <p>{t('noEligibleResources')}</p>
      ) : null}
    </>
  );
}
