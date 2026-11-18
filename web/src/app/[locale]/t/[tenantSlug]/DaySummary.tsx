import { getTranslations } from 'next-intl/server';
import { tableStyles } from '@/components/ui/styles';
import { Suspense, type ReactNode } from 'react';
import { TimeRange } from '@/components/TimeRange';
import { Section } from '@/components/layout/Section';
import { Alert } from '@/components/ui/Alert';
import { Spinner } from '@/components/ui/Icon';
import { Avatar } from '@/components/ui/Avatar';
import { api, ApiError } from '@/lib/api';

/**
 * Today in numbers, at the top of the overview (RF11). The figures render
 * at once; the short text about them streams in when it is ready, and is
 * simply absent when there is none.
 */
export async function DaySummary({ slug }: { slug: string }) {
  const t = await getTranslations('dashboard');
  let summary;
  try {
    summary = await api.dashboard.summary(slug, { narrative: false });
  } catch (error) {
    if (error instanceof ApiError) {
      // The overview is still useful without the card.
      return null;
    }
    throw error;
  }
  const { stats, timezone } = summary;

  return (
    <Section title={t('title')} variant="plain">
      <Suspense
        fallback={
          <p
            role="status"
            className="flex items-center gap-3 text-ink-muted"
            data-summary-loading
          >
            <Spinner />
            {t('narrativeLoading')}
          </p>
        }
      >
        <DayNarrative slug={slug} date={summary.date} />
      </Suspense>
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3 [&_dd]:text-[28px] [&_dd]:font-semibold [&_dd]:leading-[34px] [&_dd]:tracking-[-0.02em] [&_dd]:tabular-nums [&_dt]:text-label [&_dt]:text-ink-muted">
        <div className="flex flex-col-reverse justify-end gap-1 rounded-md border border-line text-brand-ink px-5 py-4">
          <dt>{t('bookings')}</dt>
          <dd>{stats.totalBookings}</dd>
        </div>
        <div className="flex flex-col-reverse justify-end gap-1 rounded-md border border-line text-brand-ink px-5 py-4">
          <dt>{t('cancellations')}</dt>
          <dd>{stats.cancellations}</dd>
        </div>
        <div className="flex flex-col-reverse justify-end gap-1 rounded-md border border-line text-brand-ink px-5 py-4">
          <dt>{t('ordersDue')}</dt>
          <dd>{stats.ordersDue}</dd>
        </div>
        <div className="flex flex-col-reverse justify-end gap-1 rounded-md border border-line text-brand-ink px-5 py-4">
          <dt>{t('pendingQuotes')}</dt>
          <dd>{stats.pendingQuotes}</dd>
        </div>
        <div className="flex flex-col-reverse justify-end gap-1 rounded-md border border-line text-brand-ink px-5 py-4">
          <dt>{t('occupancy')}</dt>
          <dd>{t('percent', { value: stats.occupancyPercent })}</dd>
        </div>
      </dl>
      {stats.resources.length === 0 ? (
        <p className="max-w-[72ch] text-label text-ink-muted">
          {t('noResources')}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className={tableStyles}>
            <caption>{t('byResource')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('resource')}</th>
                <th scope="col">{t('bookings')}</th>
                <th scope="col">{t('occupancy')}</th>
                <th scope="col">{t('freeWindows')}</th>
              </tr>
            </thead>
            <tbody>
              {stats.resources.map((resource) => (
                <tr key={resource.resourceId}>
                  <th scope="row">
                    <span className="flex flex-wrap items-center gap-3">
                      <Avatar name={resource.resourceName} size="sm" />
                      {resource.resourceName}
                    </span>
                  </th>
                  <td className="tabular-nums">{resource.bookings}</td>
                  <td>
                    <Occupancy value={resource.occupancyPercent}>
                      {t('percent', { value: resource.occupancyPercent })}
                    </Occupancy>
                  </td>
                  <td>
                    {resource.freeWindows.length === 0 ? (
                      <span className="text-ink-muted">
                        {t('noFreeWindows')}
                      </span>
                    ) : (
                      <ul>
                        {resource.freeWindows.map((window) => (
                          <li key={window.startsAt}>
                            <TimeRange
                              start={window.startsAt}
                              end={window.endsAt}
                              timeZone={timezone}
                              mode="time"
                            />
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

/** The text about the day. Renders nothing when the API has none to offer. */
async function DayNarrative({ slug, date }: { slug: string; date: string }) {
  let narrative: string | null = null;
  try {
    ({ narrative } = await api.dashboard.summary(slug, { date }));
  } catch (error) {
    if (!(error instanceof ApiError)) {
      throw error;
    }
  }
  return narrative ? (
    <div data-summary-narrative>
      <Alert tone="neutral" icon="sparkles">
        {narrative}
      </Alert>
    </div>
  ) : null;
}

/** A percentage with a small bar, for scanning a column at a glance. */
function Occupancy({
  value,
  children,
}: {
  value: number;
  children: ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-3">
      <span
        className="h-1.5 w-16 overflow-hidden rounded-full bg-page"
        aria-hidden="true"
      >
        <span
          className="block h-full rounded-[inherit] bg-ink-muted"
          style={{ width: `${Math.min(Math.max(value, 0), 100)}%` }}
        />
      </span>
      <span className="tabular-nums">{children}</span>
    </span>
  );
}
