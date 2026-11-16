import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { TimeRange } from '@/components/TimeRange';
import { Section } from '@/components/layout/Section';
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
    <Section title={t('title')}>
      <Suspense
        fallback={
          <p role="status" data-summary-loading>
            {t('narrativeLoading')}
          </p>
        }
      >
        <DayNarrative slug={slug} date={summary.date} />
      </Suspense>
      <dl>
        <div>
          <dt>{t('bookings')}</dt>
          <dd>{stats.totalBookings}</dd>
        </div>
        <div>
          <dt>{t('cancellations')}</dt>
          <dd>{stats.cancellations}</dd>
        </div>
        <div>
          <dt>{t('ordersDue')}</dt>
          <dd>{stats.ordersDue}</dd>
        </div>
        <div>
          <dt>{t('pendingQuotes')}</dt>
          <dd>{stats.pendingQuotes}</dd>
        </div>
        <div>
          <dt>{t('occupancy')}</dt>
          <dd>{t('percent', { value: stats.occupancyPercent })}</dd>
        </div>
      </dl>
      {stats.resources.length === 0 ? (
        <p>{t('noResources')}</p>
      ) : (
        <table>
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
                <th scope="row">{resource.resourceName}</th>
                <td>{resource.bookings}</td>
                <td>{t('percent', { value: resource.occupancyPercent })}</td>
                <td>
                  {resource.freeWindows.length === 0 ? (
                    t('noFreeWindows')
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
  return narrative ? <p data-summary-narrative>{narrative}</p> : null;
}
