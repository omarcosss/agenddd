import { getFormatter, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import type { BookingResponse } from '@/lib/api';
import { Badge, BOOKING_STATUS_TONES } from './Badge';
import { cx } from './cx';
import { Icon } from './Icon';
import { interactiveCardStyles } from './styles';

const ENDED = new Set(['cancelled', 'declined', 'expired']);

/** The month and day of an instant in a zone, as a tile. Decorative. */
export async function DateTile({
  instant,
  timeZone,
  large,
}: {
  instant: string;
  timeZone: string;
  large?: boolean;
}) {
  const format = await getFormatter();
  const date = new Date(instant);
  return (
    <span
      aria-hidden="true"
      className={cx(
        'shrink-0 rounded-md bg-page text-center',
        large ? 'w-18 py-3' : 'w-16 py-2 max-[520px]:w-13',
      )}
    >
      <span className="block text-caption font-medium uppercase text-brand-ink">
        {format.dateTime(date, { month: 'short', timeZone }).replace('.', '')}
      </span>
      <span
        className={cx(
          'block font-serif text-ink',
          large
            ? 'text-[32px] leading-9'
            : 'text-[28px] leading-8 max-[520px]:text-2xl',
        )}
      >
        {format.dateTime(date, { day: 'numeric', timeZone })}
      </span>
    </span>
  );
}

interface BookingCardProps {
  booking: BookingResponse;
  /** The booking's detail page. */
  href: string;
  /** Shows who the booking is for: the staff's view. */
  showClient?: boolean;
}

/**
 * One appointment in a list: a date tile, the service with its status, then
 * the time, who it is with and who it is for. The whole card links to the
 * booking. Times are shown in the booking's own zone.
 */
export async function BookingCard({
  booking,
  href,
  showClient,
}: BookingCardProps) {
  const t = await getTranslations('bookings');
  const tQuotes = await getTranslations('quotes');
  const format = await getFormatter();
  const start = new Date(booking.startsAt);
  const timeZone = booking.timezone;
  const time = (date: Date) =>
    format.dateTime(date, { timeStyle: 'short', timeZone });
  const weekday = format.dateTime(start, { weekday: 'short', timeZone });
  const when = booking.endsAt
    ? `${weekday} · ${time(start)} – ${time(new Date(booking.endsAt))}`
    : `${weekday} · ${time(start)}`;

  return (
    <Link
      href={href}
      className={cx(
        interactiveCardStyles,
        'flex items-center gap-5 p-5 max-[520px]:items-start max-[520px]:gap-4 max-[520px]:p-4',
      )}
      data-status={booking.status}
      data-mode={booking.mode}
    >
      <DateTile instant={booking.startsAt} timeZone={timeZone} />
      <time className="sr-only" dateTime={booking.startsAt}>
        {format.dateTime(start, { dateStyle: 'full', timeZone })}
      </time>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span
            className={cx(
              'font-semibold',
              ENDED.has(booking.status) && 'text-ink-muted line-through',
            )}
          >
            {booking.service.name}
          </span>
          <Badge tone={BOOKING_STATUS_TONES[booking.status]} dot>
            {booking.quoteDraft && booking.status === 'quote_requested'
              ? tQuotes('draftStatus')
              : t(`statuses.${booking.status}`)}
          </Badge>
          {booking.mode === 'order' ? (
            <Badge tone="neutral">{t('modes.order')}</Badge>
          ) : null}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-label text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <Icon name="clock" size="sm" />
            {when}
          </span>
          {booking.resource ? (
            <span className="inline-flex items-center gap-1.5">
              <Icon name="user" size="sm" />
              {booking.resource.name}
            </span>
          ) : null}
          {showClient ? (
            <span className="inline-flex items-center gap-1.5">
              <Icon name="user-circle" size="sm" />
              {booking.client.name}
            </span>
          ) : null}
        </span>
      </span>
      <Icon
        name="chevron-right"
        className="text-ink-subtle max-[520px]:hidden"
      />
    </Link>
  );
}
