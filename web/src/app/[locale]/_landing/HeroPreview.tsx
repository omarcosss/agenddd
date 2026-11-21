import { getFormatter, getTranslations } from 'next-intl/server';
import { Badge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';

/** The example day, as UTC instants formatted in UTC. */
const DAY = '2026-11-26';
const at = (time: string) => new Date(`${DAY}T${time}:00Z`);

const ROWS = [
  { key: 'first', time: at('09:00'), order: false },
  { key: 'second', time: at('10:30'), order: false },
  { key: 'third', time: at('16:00'), order: true },
] as const;

/** Today's figures, under the dashboard's own labels. */
const STATS = [
  { key: 'bookings', value: 6 },
  { key: 'ordersDue', value: 2 },
  { key: 'pendingQuotes', value: 1 },
] as const;

/**
 * A still of the business side: today's summary and schedule, as on the
 * overview, with a booking that just came in from the public page on top.
 * Inert, so it is neither focusable nor read out: the hero text says it.
 */
export async function HeroPreview() {
  const t = await getTranslations('landing.preview');
  const tDashboard = await getTranslations('dashboard');
  const format = await getFormatter();
  const time = (instant: Date) =>
    format.dateTime(instant, { timeStyle: 'short', timeZone: 'UTC' });
  const weekday = format.dateTime(at('12:00'), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });

  return (
    <div inert className="relative select-none pb-12 max-lg:pb-0">
      <div className="rounded-xl bg-card p-3">
        <div className="flex flex-col gap-5 rounded-lg bg-page p-5 max-sm:p-4">
          <div className="flex flex-col gap-1">
            <p className="font-serif text-display-sm">{t('today')}</p>
            <p className="text-label text-ink-muted">
              {t('business')} · {weekday}
            </p>
          </div>
          <dl className="grid grid-cols-3 gap-2">
            {STATS.map(({ key, value }) => (
              <div
                key={key}
                className="flex flex-col-reverse justify-end gap-1 rounded-md border border-line px-4 py-3 max-sm:px-3"
              >
                <dt className="text-caption text-ink-muted">
                  {tDashboard(key)}
                </dt>
                <dd className="text-[24px] font-semibold leading-8 tracking-[-0.02em] tabular-nums text-brand-ink">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          <ul className="flex flex-col divide-y divide-line">
            {ROWS.map((row) => (
              <li
                key={row.key}
                className="flex items-center gap-4 py-3 first:pt-0 last:pb-0"
              >
                <span className="w-16 shrink-0 text-label font-medium tabular-nums">
                  {time(row.time)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-label font-semibold">
                    {t(`rows.${row.key}.service`)}
                  </span>
                  <span className="block truncate text-caption text-ink-muted">
                    {t(`rows.${row.key}.meta`)}
                  </span>
                </span>
                {row.order ? (
                  <Badge tone="info">{t('order')}</Badge>
                ) : (
                  <Badge tone="success" dot>
                    {t('confirmed')}
                  </Badge>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="absolute bottom-0 -left-8 flex w-[min(360px,95%)] items-center gap-3 rounded-lg bg-page p-4 shadow-lg ring-1 ring-line max-lg:static max-lg:mt-3 max-lg:w-auto">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-ink">
          <Icon name="bell" />
        </span>
        <span className="min-w-0">
          <span className="block text-label font-semibold">
            {t('newBooking')}
          </span>
          <span className="block text-caption text-ink-muted">
            {t('newBookingDetail', {
              service: t('rows.second.service'),
              time: time(ROWS[1].time),
            })}
          </span>
        </span>
      </div>
    </div>
  );
}
