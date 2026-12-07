import { getFormatter, getTranslations } from 'next-intl/server';
import { Section } from '@/components/layout/Section';
import { Accordion, AccordionItem } from '@/components/ui/Accordion';
import { Badge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { cx } from '@/components/ui/cx';
import { Icon } from '@/components/ui/Icon';
import { Link } from '@/i18n/navigation';
import type { BookingResponse } from '@/lib/api';

export async function DashboardAgenda({
  slug,
  today,
  timezone,
  now,
  bookings,
}: {
  slug: string;
  today: string;
  timezone: string;
  now: Date;
  bookings: BookingResponse[];
}) {
  const t = await getTranslations('dashboard');
  const format = await getFormatter();
  const base = `/t/${slug}`;
  const next = bookings.find(
    (booking) => Date.parse(booking.startsAt) >= now.getTime(),
  );
  const inProgress = (booking: BookingResponse) =>
    Date.parse(booking.startsAt) < now.getTime() &&
    booking.endsAt !== null &&
    Date.parse(booking.endsAt) > now.getTime();

  const isPriority = (booking: BookingResponse) =>
    inProgress(booking) || booking === next;
  const priority = bookings.filter(isPriority);
  const other = bookings.filter((booking) => !isPriority(booking));
  const renderBooking = (booking: BookingResponse) => {
    const active = inProgress(booking);
    return (
      <li key={booking.id}>
        <Link
          href={`${base}/bookings/${booking.id}`}
          className={cx(
            'grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 gap-y-1 rounded-md px-3 py-3 text-ink hover:bg-card focus-visible:outline-2 focus-visible:outline-brand sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center',
            active && 'bg-brand-soft hover:bg-brand-soft',
          )}
        >
          <time
            dateTime={booking.startsAt}
            className="font-semibold tabular-nums"
          >
            {format.dateTime(new Date(booking.startsAt), {
              timeStyle: 'short',
              timeZone: timezone,
            })}
          </time>
          <span className="min-w-0">
            <span className="block wrap-break-word font-semibold">
              {booking.service.name}
            </span>
            <span className="mt-1 flex items-start gap-2 text-label text-ink-muted">
              <Icon name="user" size="sm" />
              <span className="min-w-0 wrap-break-word">
                {booking.client.name}
                {booking.resource ? ` · ${booking.resource.name}` : null}
              </span>
            </span>
          </span>
          {isPriority(booking) ? (
            <span className="col-start-2 justify-self-start sm:col-start-3">
              <Badge tone={active ? 'brand' : 'neutral'}>
                {t(active ? 'inProgress' : 'upNext')}
              </Badge>
            </span>
          ) : null}
        </Link>
      </li>
    );
  };

  return (
    <Section
      title={t('agenda')}
      variant="plain"
      actions={
        <ButtonLink
          href={`${base}/calendar?view=day&date=${today}`}
          variant="ghost"
          size="sm"
          iconEnd="arrow-right"
        >
          {t('openCalendar')}
        </ButtonLink>
      }
    >
      {priority.length > 0 ? (
        <ul className="divide-y divide-line">{priority.map(renderBooking)}</ul>
      ) : (
        <p className="flex items-center gap-3 rounded-md bg-card px-4 py-4 text-ink-muted">
          <Icon name="calendar" size="sm" />
          {t(bookings.length ? 'noUpcomingToday' : 'emptyAgenda')}
        </p>
      )}
      {other.length > 0 ? (
        <Accordion>
          <AccordionItem
            id="other-appointments"
            title={t('otherAppointments')}
            summary={format.number(other.length)}
          >
            <ul className="divide-y divide-line">{other.map(renderBooking)}</ul>
          </AccordionItem>
        </Accordion>
      ) : null}
    </Section>
  );
}
