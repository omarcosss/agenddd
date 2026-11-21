import { getFormatter, getTranslations } from 'next-intl/server';
import { Money } from '@/components/Money';
import { Avatar } from '@/components/ui/Avatar';
import { Badge, BOOKING_STATUS_TONES } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { cx } from '@/components/ui/cx';
import { Icon } from '@/components/ui/Icon';
import { Link } from '@/i18n/navigation';
import type { BookingResponse } from '@/lib/api';
import type { EventColor } from './colors';

interface BookingPanelProps {
  booking: BookingResponse;
  color: EventColor;
  /** The booking's own page, with every action. */
  openHref: string;
  /** Back to the day's agenda. */
  closeHref: string;
  timeZone: string;
}

/**
 * The booking picked on the grid: the essentials at a glance, and a way to
 * its page for anything that changes it (reschedule, cancel, quote).
 */
export async function BookingPanel({
  booking,
  color,
  openHref,
  closeHref,
  timeZone,
}: BookingPanelProps) {
  const t = await getTranslations('bookings');
  const tCal = await getTranslations('calendar');
  const format = await getFormatter();
  const start = new Date(booking.startsAt);
  const time = (date: Date) =>
    format.dateTime(date, { timeStyle: 'short', timeZone });

  return (
    <article
      className="flex flex-col gap-5"
      aria-label={tCal('details')}
      data-booking-panel={booking.id}
    >
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={BOOKING_STATUS_TONES[booking.status]} dot>
            {t(`statuses.${booking.status}`)}
          </Badge>
          <Badge tone="neutral">{t(`modes.${booking.mode}`)}</Badge>
        </div>
        <h3 className="font-serif text-display-sm">{booking.service.name}</h3>
      </header>

      <ul className="flex flex-col gap-3 text-label">
        <li className="flex items-start gap-3">
          <Icon name="calendar" size="sm" className="mt-0.5 text-ink-subtle" />
          <span className="first-letter:uppercase">
            {format.dateTime(start, { dateStyle: 'full', timeZone })}
          </span>
        </li>
        <li className="flex items-start gap-3">
          <Icon name="clock" size="sm" className="mt-0.5 text-ink-subtle" />
          <span className="tabular-nums">
            {booking.endsAt
              ? `${time(start)} – ${time(new Date(booking.endsAt))}`
              : `${t('pickup')} · ${time(start)}`}
          </span>
        </li>
        {booking.resource ? (
          <li className="flex items-start gap-3">
            <span className="grid size-4 shrink-0 place-items-center">
              <span className={cx('size-2.5 rounded-full', color.dot)} />
            </span>
            <span>{booking.resource.name}</span>
          </li>
        ) : null}
        <li className="flex items-start gap-3">
          <Icon name="tag" size="sm" className="mt-0.5 text-ink-subtle" />
          <span className="tabular-nums">
            {booking.priceCents === null ? (
              t('priceToQuote')
            ) : (
              <Money cents={booking.priceCents} currency={booking.currency} />
            )}
          </span>
        </li>
      </ul>

      <div className="flex items-center gap-3 rounded-md bg-card p-3">
        <Avatar name={booking.client.name} size="md" />
        <div className="min-w-0">
          <p className="truncate font-medium">{booking.client.name}</p>
          {booking.client.email ? (
            <p className="truncate text-label text-ink-muted">
              {booking.client.email}
            </p>
          ) : null}
        </div>
      </div>

      {booking.clientNotes ? (
        <div>
          <p className="mb-1 text-caption font-medium uppercase text-ink-muted">
            {t('clientNotes')}
          </p>
          <p className="whitespace-pre-line text-label [overflow-wrap:anywhere]">
            {booking.clientNotes}
          </p>
        </div>
      ) : null}
      {booking.internalNotes ? (
        <div>
          <p className="mb-1 text-caption font-medium uppercase text-ink-muted">
            {t('internalNotes')}
          </p>
          <p className="whitespace-pre-line text-label [overflow-wrap:anywhere]">
            {booking.internalNotes}
          </p>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <ButtonLink href={openHref} iconEnd="arrow-right">
          {tCal('openBooking')}
        </ButtonLink>
        <Link
          href={closeHref}
          scroll={false}
          className="inline-flex h-11 items-center rounded-md px-4 text-body font-medium text-ink-muted no-underline transition-colors duration-150 hover:bg-card-hover hover:text-ink"
        >
          {tCal('backToAgenda')}
        </Link>
      </div>
    </article>
  );
}

export interface AgendaItem {
  id: string;
  title: string;
  client: string;
  timeLabel: string;
  color: EventColor;
  pending: boolean;
  href: string;
}

/** The day's bookings in order of time, for when none is picked. */
export async function DayAgenda({
  heading,
  items,
}: {
  heading: string;
  items: AgendaItem[];
}) {
  const t = await getTranslations('calendar');
  return (
    <section className="flex flex-col gap-3" aria-label={t('agenda')}>
      <h3 className="font-semibold first-letter:uppercase">{heading}</h3>
      {items.length === 0 ? (
        <p className="rounded-md bg-card p-4 text-label text-ink-muted">
          {t('emptyDay')}
        </p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {items.map((item) => (
            <li key={item.id}>
              <Link
                href={item.href}
                scroll={false}
                className="flex items-start gap-3 rounded-md px-3 py-2.5 text-ink no-underline transition-colors duration-150 hover:bg-card"
              >
                <span
                  aria-hidden="true"
                  className={cx(
                    'mt-1.5 size-2.5 shrink-0 rounded-full',
                    item.color.dot,
                    item.pending && 'opacity-50',
                  )}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">
                    {item.title}
                  </span>
                  <span className="block truncate text-label text-ink-muted">
                    <span className="tabular-nums">{item.timeLabel}</span> ·{' '}
                    {item.client}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
