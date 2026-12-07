import { getFormatter, getTranslations } from 'next-intl/server';
import { Section } from '@/components/layout/Section';
import { Badge } from '@/components/ui/Badge';
import { cx } from '@/components/ui/cx';
import { Icon } from '@/components/ui/Icon';
import { Link } from '@/i18n/navigation';
import type { DashboardSummaryResponse } from '@/lib/api';
import { CapacityMeter } from './DashboardControls';

export async function DashboardOutlook({
  slug,
  today,
  days,
  showAppointments,
  showOrders,
  orderDailyCapacity,
}: {
  slug: string;
  today: string;
  days: NonNullable<DashboardSummaryResponse['stats']['week']>;
  showAppointments: boolean;
  showOrders: boolean;
  orderDailyCapacity: number | null;
}) {
  const t = await getTranslations('dashboard');
  const format = await getFormatter();
  const hours = (minutes: number) =>
    format.number(minutes / 60, { maximumFractionDigits: 2 });

  return (
    <Section
      id="weekly-outlook"
      title={t('nextSevenDays')}
      description={t('outlookDescription')}
    >
      <table className="w-full table-fixed text-left text-label">
        <caption className="sr-only">{t('nextSevenDays')}</caption>
        <thead className="text-ink-muted">
          <tr>
            <th
              scope="col"
              className="w-[34%] pb-3 pr-2 font-medium sm:w-[30%]"
            >
              {t('outlookDay')}
            </th>
            {showAppointments ? (
              <th scope="col" className="px-2 pb-3 font-medium sm:px-4">
                {t('outlookHours')}
              </th>
            ) : null}
            {showOrders ? (
              <th scope="col" className="pl-2 pb-3 font-medium sm:pl-4">
                {t('outlookPickups')}
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {days.map((day) => {
            const isToday = day.date === today;
            const date = new Date(`${day.date}T00:00:00Z`);
            return (
              <tr
                key={day.date}
                className={cx(
                  'border-t border-line',
                  isToday && 'bg-brand-soft',
                )}
              >
                <th scope="row" className="pr-2 font-medium">
                  <Link
                    href={`/t/${slug}/calendar?view=day&date=${day.date}`}
                    aria-current={isToday ? 'date' : undefined}
                    className={cx(
                      'flex min-h-11 flex-wrap items-center gap-x-2 rounded-sm px-2 py-1.5 hover:underline focus-visible:outline-2 focus-visible:outline-brand sm:flex-nowrap sm:px-3',
                      isToday ? 'text-brand-ink' : 'text-ink',
                    )}
                  >
                    <Icon name="calendar" size="sm" className="max-sm:hidden" />
                    <time dateTime={day.date}>
                      {format.dateTime(date, {
                        timeZone: 'UTC',
                        weekday: 'short',
                        day: 'numeric',
                        month: 'short',
                      })}
                    </time>
                    {isToday ? (
                      <Badge tone="brand">{t('outlookToday')}</Badge>
                    ) : null}
                  </Link>
                </th>
                {showAppointments ? (
                  <td className="px-2 py-2 sm:px-4">
                    {day.scheduledMinutes > 0 ? (
                      <CapacityMeter
                        label={t('outlookHours')}
                        value={day.bookedMinutes}
                        maxValue={day.scheduledMinutes}
                        display={t('outlookHourRatio', {
                          booked: hours(day.bookedMinutes),
                          scheduled: hours(day.scheduledMinutes),
                        })}
                        fullLabel={t('outlookFull')}
                      />
                    ) : (
                      <span className="text-ink-muted">{t('closed')}</span>
                    )}
                  </td>
                ) : null}
                {showOrders ? (
                  <td className="pl-2 pr-1 py-2 sm:pl-4 sm:pr-3">
                    {orderDailyCapacity === null ? (
                      <span className="tabular-nums">
                        {t('ordersDueCount', { count: day.ordersDue })}
                      </span>
                    ) : (
                      <CapacityMeter
                        label={t('outlookPickups')}
                        value={day.ordersDue}
                        maxValue={orderDailyCapacity}
                        display={t('outlookPickupRatio', {
                          count: day.ordersDue,
                          capacity: orderDailyCapacity,
                        })}
                        fullLabel={t('outlookFull')}
                      />
                    )}
                  </td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </Section>
  );
}
