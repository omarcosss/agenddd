import { getFormatter, getTranslations } from 'next-intl/server';
import { DateTime } from '@/components/DateTime';
import { EmptyState } from '@/components/feedback/EmptyState';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { Alert } from '@/components/ui/Alert';
import { BookingCard, DateTile } from '@/components/ui/BookingCard';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { Icon } from '@/components/ui/Icon';
import { api, type BookingResponse, type TenantResponse } from '@/lib/api';
import { BookingsList } from './BookingsList';

const PENDING_QUOTE = new Set(['quote_requested', 'quote_sent']);
const HISTORY_LIMIT = 10;

/**
 * What a client sees of a business: their next booking, the quotes they
 * asked for and where each stands, then what is coming and what is past.
 * No figures, no management: one list and one button to book.
 */
export async function ClientHome({ tenant }: { tenant: TenantResponse }) {
  const t = await getTranslations('client');
  const tNav = await getTranslations('nav');
  const format = await getFormatter();
  const bookings = await api.bookings.list(tenant.slug, {});
  const base = `/t/${tenant.slug}`;
  const now = Date.now();
  const byStart = (a: BookingResponse, b: BookingResponse) =>
    a.startsAt.localeCompare(b.startsAt);

  const upcoming = bookings
    .filter(
      (b) => b.status === 'confirmed' && new Date(b.startsAt) >= new Date(now),
    )
    .sort(byStart);
  // A sent quote waits for the client's answer, so it leads.
  const requests = bookings
    .filter((b) => PENDING_QUOTE.has(b.status))
    .sort(
      (a, b) =>
        Number(b.status === 'quote_sent') - Number(a.status === 'quote_sent') ||
        byStart(a, b),
    );
  const shown = new Set([...upcoming, ...requests].map((b) => b.id));
  const history = bookings
    .filter((b) => !shown.has(b.id))
    .sort((a, b) => byStart(b, a))
    .slice(0, HISTORY_LIMIT);
  const [next, ...later] = upcoming;
  const canBook = tenant.publicPageEnabled;

  const timeOf = (booking: BookingResponse) => {
    const zone = booking.timezone;
    const time = (iso: string) =>
      format.dateTime(new Date(iso), { timeStyle: 'short', timeZone: zone });
    return booking.endsAt
      ? `${time(booking.startsAt)} – ${time(booking.endsAt)}`
      : time(booking.startsAt);
  };

  return (
    <>
      <PageHeader
        title={t('myBookings')}
        actions={
          canBook && bookings.length > 0 ? (
            <ButtonLink href={`/b/${tenant.slug}`} iconStart="plus">
              {tNav('newBooking')}
            </ButtonLink>
          ) : undefined
        }
      />
      {canBook || bookings.length === 0 ? null : (
        <Alert tone="neutral">{t('cannotBook')}</Alert>
      )}

      {bookings.length === 0 ? (
        <EmptyState
          action={
            canBook ? (
              <ButtonLink
                href={`/b/${tenant.slug}`}
                variant="secondary"
                iconStart="plus"
              >
                {tNav('newBooking')}
              </ButtonLink>
            ) : undefined
          }
        >
          {canBook ? t('none') : t('cannotBook')}
        </EmptyState>
      ) : null}

      {next ? (
        <Section title={t('nextBooking')} variant="plain">
          <div
            className="flex flex-col gap-5 rounded-lg bg-card p-6 max-sm:p-5"
            data-next-booking
          >
            <div className="flex items-center gap-5">
              <DateTile
                instant={next.startsAt}
                timeZone={next.timezone}
                large
              />
              <div className="flex min-w-0 flex-col gap-1">
                <p className="text-title-lg font-semibold">
                  {next.service.name}
                </p>
                <p className="text-ink-muted">
                  <DateTime value={next.startsAt} timeZone={next.timezone} />
                </p>
                <p className="flex flex-wrap items-center gap-x-4 text-label text-ink-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <Icon name="clock" size="sm" />
                    <span className="tabular-nums">{timeOf(next)}</span>
                  </span>
                  {next.resource ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Icon name="user" size="sm" />
                      {next.resource.name}
                    </span>
                  ) : null}
                </p>
              </div>
            </div>
            <ButtonLink
              href={`${base}/bookings/${next.id}`}
              variant="secondary"
              iconEnd="arrow-right"
              className="self-start"
            >
              {t('details')}
            </ButtonLink>
          </div>
        </Section>
      ) : null}

      {requests.length > 0 ? (
        <Section title={t('requests')} variant="plain">
          <ul className="flex flex-col gap-3" data-quote-requests>
            {requests.map((booking) => (
              <li key={booking.id}>
                <BookingCard
                  booking={booking}
                  href={`${base}/bookings/${booking.id}`}
                />
                {booking.status === 'quote_sent' ? (
                  <p className="mt-2 px-1 text-label font-medium text-brand-ink">
                    {t('answerNeeded')}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {later.length > 0 ? (
        <Section title={t('upcoming')} variant="plain">
          <BookingsList slug={tenant.slug} bookings={later} />
        </Section>
      ) : null}

      {history.length > 0 ? (
        <details className="group" data-history>
          <summary className="flex cursor-pointer list-none items-center gap-2 text-title font-semibold [&::-webkit-details-marker]:hidden">
            {t('history')}
            <Icon
              name="chevron-down"
              className="transition-transform group-open:rotate-180"
            />
          </summary>
          <div className="mt-4">
            <BookingsList slug={tenant.slug} bookings={history} />
          </div>
        </details>
      ) : null}
    </>
  );
}
