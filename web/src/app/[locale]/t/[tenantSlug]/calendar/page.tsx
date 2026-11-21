import { getFormatter, getLocale, getTranslations } from 'next-intl/server';
import { PageHeader } from '@/components/layout/PageHeader';
import { Calendar } from '@/components/ui/Calendar';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { cx } from '@/components/ui/cx';
import { Icon } from '@/components/ui/Icon';
import { buttonStyles, iconButtonStyles } from '@/components/ui/styles';
import { DateTile } from '@/components/ui/BookingCard';
import { Link } from '@/i18n/navigation';
import { api, ApiError, type BookingResponse } from '@/lib/api';
import { requireStaff } from '@/lib/auth/staff';
import {
  addDays,
  todayIn,
  weekStart,
  zonedDateTimeToIso,
  zonedDayMinutes,
} from '@/lib/time';
import { BookingPanel, DayAgenda, type AgendaItem } from './BookingPanel';
import { NEUTRAL_COLOR, RESOURCE_COLORS, type EventColor } from './colors';
import {
  WeekGrid,
  type GridDay,
  type GridEvent,
  type GridOrder,
} from './WeekGrid';

interface CalendarPageProps {
  params: Promise<{ tenantSlug: string }>;
  searchParams: Promise<{
    date?: string;
    view?: string;
    resource?: string;
    booking?: string;
  }>;
}

/** What the calendar draws: bookings that are, or may yet be, on. */
const SHOWN = new Set(['confirmed', 'quote_requested', 'quote_sent']);
const DEFAULT_FROM_HOUR = 8;
const DEFAULT_TO_HOUR = 18;
const MIN_HOURS = 6;
const SEGMENT =
  'inline-flex h-full items-center gap-2 whitespace-nowrap rounded-sm px-4 text-label font-medium text-ink-muted no-underline transition-colors duration-150 hover:text-ink aria-[current=page]:bg-page aria-[current=page]:text-ink';

function validDate(value: string | undefined): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  return Number.isNaN(Date.parse(`${value}T00:00:00Z`)) ? null : value;
}

const minutesOf = (hhmm: string) => {
  const [hour, minute] = hhmm.split(':').map(Number);
  return (hour ?? 0) * 60 + (minute ?? 0);
};

/**
 * The calendar of owners and staff: a week (or a day) of the business on a
 * time grid, colored by resource, beside a month picker and the details of
 * whatever is picked. Day, view, resource and booking all live in the URL,
 * so every state can be linked and reloaded.
 */
export default async function CalendarPage({
  params,
  searchParams,
}: CalendarPageProps) {
  const { tenantSlug } = await params;
  const query = await searchParams;
  const tenant = await requireStaff(tenantSlug);
  const t = await getTranslations('calendar');
  const tBookings = await getTranslations('bookings');
  const tNav = await getTranslations('nav');
  const format = await getFormatter();
  const locale = await getLocale();
  const zone = tenant.timezone;
  const base = `/t/${tenant.slug}`;
  const path = `${base}/calendar`;

  const today = todayIn(zone);
  const date = validDate(query.date) ?? today;
  const view = query.view === 'day' ? 'day' : 'week';
  const first = view === 'day' ? date : weekStart(date);
  const dates = Array.from({ length: view === 'day' ? 1 : 7 }, (_, index) =>
    addDays(first, index),
  );
  const last = dates.at(-1) ?? first;

  const [all, resources, businessHours] = await Promise.all([
    api.bookings.list(tenant.slug, {
      from: zonedDateTimeToIso(`${first}T00:00`, zone),
      to: zonedDateTimeToIso(`${addDays(last, 1)}T00:00`, zone),
    }),
    api.resources.list(tenant.slug),
    api.businessHours.get(tenant.slug),
  ]);

  const resource = resources.find(
    (candidate) => candidate.id === query.resource,
  );
  const colorOf = (booking: BookingResponse): EventColor => {
    const index = resources.findIndex(
      (candidate) => candidate.id === booking.resource?.id,
    );
    return index === -1
      ? NEUTRAL_COLOR
      : (RESOURCE_COLORS[index % RESOURCE_COLORS.length] ?? NEUTRAL_COLOR);
  };

  /** A link to this page with some of the state changed. */
  const link = (
    change: {
      date?: string;
      view?: 'day' | 'week';
      resource?: string | null;
      booking?: string | null;
    } = {},
  ) => {
    const next = {
      date: change.date ?? date,
      view: change.view ?? view,
      resource: change.resource === undefined ? resource?.id : change.resource,
      booking: change.booking === undefined ? undefined : change.booking,
    };
    const search = new URLSearchParams();
    search.set('date', next.date);
    if (next.view === 'day') search.set('view', 'day');
    if (next.resource) search.set('resource', next.resource);
    if (next.booking) search.set('booking', next.booking);
    return `${path}?${search}`;
  };

  // The booking in the panel: from this range, or fetched when it lies outside.
  let selected: BookingResponse | null = null;
  if (query.booking) {
    selected = all.find((booking) => booking.id === query.booking) ?? null;
    if (!selected) {
      try {
        selected = await api.bookings.get(tenant.slug, query.booking);
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
      }
    }
  }

  const shown = all.filter(
    (booking) =>
      SHOWN.has(booking.status) &&
      (!resource || booking.resource?.id === resource.id),
  );

  const clock = (instant: string) =>
    format.dateTime(new Date(instant), { timeStyle: 'short', timeZone: zone });

  // Place each booking on its day.
  const byDay = new Map<string, { events: GridEvent[]; orders: GridOrder[] }>(
    dates.map((day) => [day, { events: [], orders: [] }]),
  );
  const agenda = new Map<string, (AgendaItem & { start: number })[]>();
  let earliest = Infinity;
  let latest = -Infinity;
  for (const booking of shown) {
    const startsAt = zonedDayMinutes(booking.startsAt, zone);
    const bucket = byDay.get(startsAt.date);
    if (!bucket) continue;
    const color = colorOf(booking);
    const pending = booking.status !== 'confirmed';
    const common = {
      id: booking.id,
      title: booking.service.name,
      client: booking.client.name,
      color,
      pending,
      selected: booking.id === selected?.id,
      href: link({ booking: booking.id }),
    };
    const status = tBookings(`statuses.${booking.status}`);
    let timeLabel: string;
    let start = startsAt.minutes;
    if (booking.endsAt) {
      const endsAt = zonedDayMinutes(booking.endsAt, zone);
      const end =
        endsAt.date === startsAt.date
          ? Math.max(endsAt.minutes, start + 15)
          : 24 * 60;
      timeLabel = `${clock(booking.startsAt)} – ${clock(booking.endsAt)}`;
      bucket.events.push({
        ...common,
        start,
        end,
        timeLabel,
        label: `${booking.service.name}, ${timeLabel}, ${booking.client.name}, ${status}`,
      });
      earliest = Math.min(earliest, start);
      latest = Math.max(latest, end);
    } else {
      timeLabel = clock(booking.startsAt);
      bucket.orders.push({
        ...common,
        timeLabel,
        label: `${booking.service.name}, ${tBookings('pickup')} ${timeLabel}, ${booking.client.name}, ${status}`,
      });
      earliest = Math.min(earliest, start);
      latest = Math.max(latest, start + 60);
    }
    const list = agenda.get(startsAt.date) ?? [];
    list.push({
      id: booking.id,
      title: booking.service.name,
      client: booking.client.name,
      timeLabel: booking.endsAt
        ? timeLabel
        : `${tBookings('pickup')} ${timeLabel}`,
      color,
      pending,
      href: link({ booking: booking.id }),
      start,
    });
    agenda.set(startsAt.date, list);
  }

  // The hours drawn: the business's, widened to hold every booking.
  const windows = businessHours.map((window) => ({
    weekday: window.weekday,
    start: minutesOf(window.start),
    end: minutesOf(window.end),
  }));
  let fromHour = windows.length
    ? Math.floor(Math.min(...windows.map((window) => window.start)) / 60)
    : DEFAULT_FROM_HOUR;
  let toHour = windows.length
    ? Math.ceil(Math.max(...windows.map((window) => window.end)) / 60)
    : DEFAULT_TO_HOUR;
  if (Number.isFinite(earliest))
    fromHour = Math.min(fromHour, Math.floor(earliest / 60));
  if (Number.isFinite(latest))
    toHour = Math.max(toHour, Math.ceil(latest / 60));
  fromHour = Math.max(0, fromHour);
  toHour = Math.min(24, Math.max(toHour, fromHour + MIN_HOURS));
  fromHour = Math.min(fromHour, toHour - MIN_HOURS);

  const closedSpans = (day: string) => {
    if (windows.length === 0) return [];
    const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
    const open = windows
      .filter((window) => window.weekday === weekday)
      .toSorted((a, b) => a.start - b.start);
    const spans: { start: number; end: number }[] = [];
    let cursor = fromHour * 60;
    for (const window of open) {
      if (window.start > cursor) {
        spans.push({ start: cursor, end: Math.min(window.start, toHour * 60) });
      }
      cursor = Math.max(cursor, window.end);
    }
    if (cursor < toHour * 60) spans.push({ start: cursor, end: toHour * 60 });
    return spans.filter((span) => span.end > span.start);
  };

  const noon = (day: string) => new Date(`${day}T12:00:00Z`);
  const gridDays: GridDay[] = dates.map((day) => ({
    date: day,
    weekday: format
      .dateTime(noon(day), { weekday: 'short', timeZone: 'UTC' })
      .replace('.', ''),
    dayNumber: format.dateTime(noon(day), { day: 'numeric', timeZone: 'UTC' }),
    today: day === today,
    href:
      view === 'week'
        ? link({ date: day, view: 'day', booking: null })
        : undefined,
    events: byDay.get(day)?.events ?? [],
    orders: byDay.get(day)?.orders ?? [],
    closed: closedSpans(day),
  }));

  const nowMinutes = dates.includes(today)
    ? zonedDayMinutes(new Date(), zone).minutes
    : null;
  const zoneName =
    new Intl.DateTimeFormat(locale, { timeZone: zone, timeZoneName: 'short' })
      .formatToParts(new Date())
      .find((part) => part.type === 'timeZoneName')?.value ?? zone;
  const hourLabels = Array.from({ length: toHour - fromHour }, (_, index) =>
    format.dateTime(new Date(Date.UTC(2000, 0, 1, fromHour + index)), {
      timeStyle: 'short',
      timeZone: 'UTC',
    }),
  );

  const count = [...byDay.values()].reduce(
    (sum, day) => sum + day.events.length + day.orders.length,
    0,
  );
  const range =
    view === 'day'
      ? format.dateTime(noon(date), { dateStyle: 'full', timeZone: 'UTC' })
      : `${format.dateTime(noon(first), { day: 'numeric', month: 'short', timeZone: 'UTC' })} – ${format.dateTime(noon(last), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}`;
  const step = view === 'day' ? 1 : 7;
  const dayAgenda = (agenda.get(date) ?? [])
    .toSorted((a, b) => a.start - b.start)
    .map(({ start: _start, ...item }) => item);

  return (
    <>
      <PageHeader
        title={t('title')}
        actions={
          <ButtonLink
            href={`${base}/bookings/new?date=${date}`}
            iconStart="plus"
          >
            {tNav('newBooking')}
          </ButtonLink>
        }
      />
      <div className="rounded-lg border border-line" data-calendar>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 border-b border-line p-5">
          <div className="flex min-w-0 items-center gap-4">
            <DateTile instant={noon(date).toISOString()} timeZone="UTC" large />
            <div className="min-w-0">
              <h2 className="font-serif text-display-sm first-letter:uppercase">
                {range}
              </h2>
              <p className="text-label text-ink-muted">
                {t(view === 'day' ? 'countDay' : 'countWeek', { count })}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div
              className="inline-flex items-center rounded-md bg-field ring-1 ring-line-strong"
              role="group"
              aria-label={t('navigate')}
            >
              <Link
                href={link({ date: addDays(date, -step), booking: null })}
                aria-label={t(view === 'day' ? 'previousDay' : 'previousWeek')}
                className={iconButtonStyles({ size: 'sm' })}
              >
                <Icon name="chevron-left" />
              </Link>
              <Link
                href={link({ date: today, booking: null })}
                aria-current={date === today ? 'date' : undefined}
                className={buttonStyles({ variant: 'ghost', size: 'sm' })}
              >
                {t('today')}
              </Link>
              <Link
                href={link({ date: addDays(date, step), booking: null })}
                aria-label={t(view === 'day' ? 'nextDay' : 'nextWeek')}
                className={iconButtonStyles({ size: 'sm' })}
              >
                <Icon name="chevron-right" />
              </Link>
            </div>
            <nav aria-label={t('view')}>
              <ul className="inline-flex h-11 gap-1 rounded-md bg-card p-1">
                {(['week', 'day'] as const).map((option) => (
                  <li key={option}>
                    <Link
                      href={link({ view: option, booking: null })}
                      aria-current={view === option ? 'page' : undefined}
                      className={SEGMENT}
                    >
                      {t(option)}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </div>

        {resources.length > 1 ? (
          <nav
            aria-label={t('filterResources')}
            className="overflow-x-auto border-b border-line px-5 py-3 [scrollbar-width:none]"
          >
            <ul className="inline-flex h-11 gap-1 rounded-md bg-card p-1">
              <li>
                <Link
                  href={link({ resource: null, booking: null })}
                  aria-current={resource ? undefined : 'page'}
                  className={SEGMENT}
                >
                  {t('allResources')}
                </Link>
              </li>
              {resources.map((candidate, index) => (
                <li key={candidate.id}>
                  <Link
                    href={link({ resource: candidate.id, booking: null })}
                    aria-current={
                      resource?.id === candidate.id ? 'page' : undefined
                    }
                    className={SEGMENT}
                  >
                    <span
                      aria-hidden="true"
                      className={cx(
                        'size-2.5 rounded-full',
                        RESOURCE_COLORS[index % RESOURCE_COLORS.length]?.dot,
                        !candidate.active && 'opacity-40',
                      )}
                    />
                    {candidate.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}

        <div className="grid @[960px]:grid-cols-[320px_minmax(0,1fr)]">
          <aside className="flex flex-col gap-6 border-b border-line p-5 @[960px]:border-b-0 @[960px]:border-r">
            <Calendar
              bare
              allowPast
              selected={date}
              today={today}
              path={path}
              query={{
                ...(view === 'day' ? { view: 'day' } : {}),
                ...(resource ? { resource: resource.id } : {}),
              }}
              label={t('miniCalendar')}
            />
            <div className="border-t border-line pt-5">
              {selected ? (
                <BookingPanel
                  booking={selected}
                  color={colorOf(selected)}
                  openHref={`${base}/bookings/${selected.id}`}
                  closeHref={link({ booking: null })}
                  timeZone={zone}
                />
              ) : (
                <DayAgenda
                  heading={format.dateTime(noon(date), {
                    dateStyle: 'full',
                    timeZone: 'UTC',
                  })}
                  items={dayAgenda}
                />
              )}
            </div>
          </aside>
          <WeekGrid
            days={gridDays}
            fromHour={fromHour}
            toHour={toHour}
            nowMinutes={
              nowMinutes !== null &&
              nowMinutes >= fromHour * 60 &&
              nowMinutes <= toHour * 60
                ? nowMinutes
                : null
            }
            hourLabels={hourLabels}
            labels={{
              grid: t('grid'),
              orders: t('orders'),
              zone: zoneName,
              now: t('now'),
            }}
          />
        </div>
      </div>
      <p className="-mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-caption text-ink-muted">
        <span className="inline-flex items-center gap-2">
          <span
            className="h-3 w-5 rounded-xs bg-surface-sunken"
            aria-hidden="true"
          />
          {t('legendClosed')}
        </span>
        <span className="inline-flex items-center gap-2">
          <span
            className="h-3 w-5 rounded-xs border border-dashed border-ink-subtle"
            aria-hidden="true"
          />
          {t('legendPending')}
        </span>
      </p>
    </>
  );
}
