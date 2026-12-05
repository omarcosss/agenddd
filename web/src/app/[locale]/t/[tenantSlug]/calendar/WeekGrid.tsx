import { Link } from '@/i18n/navigation';
import { cx } from '@/components/ui/cx';
import { Icon } from '@/components/ui/Icon';
import type { EventColor } from './colors';
import { assignLanes } from './lanes';

/** Pixels per hour on the grid. */
export const HOUR_PX = 64;
/** Shortest an event is drawn, so a 15-minute booking can still be read and pressed. */
const MIN_EVENT_PX = 28;
const GUTTER_PX = 60;
const MIN_DAY_PX = 128;

export interface GridEvent {
  id: string;
  title: string;
  client: string;
  /** Minutes since midnight, on the clock of the business. */
  start: number;
  end: number;
  timeLabel: string;
  color: EventColor;
  /** Waiting on a quote: drawn dashed. */
  pending: boolean;
  selected: boolean;
  href: string;
  /** The full sentence for assistive technology. */
  label: string;
}

export interface GridOrder {
  id: string;
  title: string;
  client: string;
  timeLabel: string;
  color: EventColor;
  pending: boolean;
  selected: boolean;
  href: string;
  label: string;
}

export interface GridDay {
  date: string;
  weekday: string;
  dayNumber: string;
  today: boolean;
  /** Where the day's own page is: its header links there from the week. */
  href?: string;
  events: GridEvent[];
  orders: GridOrder[];
  /** Spans, in minutes, when the business is closed. */
  closed: { start: number; end: number }[];
}

interface WeekGridProps {
  days: GridDay[];
  /** First and last hour shown. */
  fromHour: number;
  toHour: number;
  /** Minutes since midnight of now, when today is in view. */
  nowMinutes: number | null;
  hourLabels: string[];
  labels: { grid: string; orders: string; zone: string; now: string };
}

/**
 * The time grid: a column per day, a row per hour. Bookings sit where they
 * happen and overlapping ones share the column; orders, which have a pickup
 * time but no length, wait in a strip above; hours when the business is
 * closed are shaded. Everything is drawn on the server and every event is a
 * link to its details.
 */
export function WeekGrid({
  days,
  fromHour,
  toHour,
  nowMinutes,
  hourLabels,
  labels,
}: WeekGridProps) {
  const columns = `${GUTTER_PX}px repeat(${days.length}, minmax(0, 1fr))`;
  const height = (toHour - fromHour) * HOUR_PX;
  const top = (minutes: number) => ((minutes - fromHour * 60) / 60) * HOUR_PX;
  const hasOrders = days.some((day) => day.orders.length > 0);

  return (
    <div role="region" aria-label={labels.grid} className="overflow-x-auto">
      <div style={{ minWidth: GUTTER_PX + days.length * MIN_DAY_PX }}>
        <div
          className="grid border-b border-line"
          style={{ gridTemplateColumns: columns }}
        >
          <span className="px-2 py-3 text-caption text-ink-subtle">
            {labels.zone}
          </span>
          {days.map((day) => {
            const head = (
              <>
                <span className="text-caption font-medium uppercase text-ink-muted">
                  {day.weekday}
                </span>
                <span
                  className={cx(
                    'grid size-8 place-items-center rounded-full font-serif text-title',
                    day.today ? 'bg-brand text-on-brand' : 'text-ink',
                  )}
                >
                  {day.dayNumber}
                </span>
              </>
            );
            return (
              <div
                key={day.date}
                className="border-l border-line"
                data-day-head={day.date}
              >
                {day.href ? (
                  <Link
                    href={day.href}
                    className="flex flex-col items-center gap-1 px-2 py-3 text-ink no-underline transition-colors duration-150 hover:bg-card-hover"
                  >
                    {head}
                  </Link>
                ) : (
                  <div className="flex flex-col items-center gap-1 px-2 py-3">
                    {head}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {hasOrders ? (
          <div
            className="grid border-b border-line bg-card/50"
            style={{ gridTemplateColumns: columns }}
            data-orders-strip
          >
            <span className="flex items-start gap-1 px-2 py-2 text-caption font-medium text-ink-muted">
              <Icon name="shopping-bag" size="sm" />
              <span className="sr-only">{labels.orders}</span>
            </span>
            {days.map((day) => (
              <ul
                key={day.date}
                className="flex min-w-0 flex-col gap-1 border-l border-line p-1"
              >
                {day.orders.map((order) => (
                  <li key={order.id}>
                    <Link
                      href={order.href}
                      aria-label={order.label}
                      aria-current={order.selected ? 'true' : undefined}
                      className={cx(
                        'block overflow-hidden rounded-sm px-2 py-1 text-caption leading-tight no-underline transition-shadow duration-150 hover:shadow-md',
                        order.pending ? order.color.dashed : order.color.solid,
                        order.selected && 'ring-2 ring-ink',
                      )}
                    >
                      <span
                        className={cx(
                          'block truncate font-semibold',
                          order.color.title,
                        )}
                      >
                        {order.title}
                      </span>
                      <span className="block truncate tabular-nums text-ink-muted">
                        {order.timeLabel} · {order.client}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ))}
          </div>
        ) : null}

        <div
          className="grid"
          style={{ gridTemplateColumns: columns, height }}
          data-time-grid
        >
          <div className="relative" aria-hidden="true">
            {hourLabels.map((label, index) => (
              <span
                key={label}
                className={cx(
                  'absolute right-2 text-caption tabular-nums text-ink-subtle',
                  index === 0 ? 'top-0' : '-translate-y-1/2',
                )}
                style={{ top: index * HOUR_PX }}
              >
                {index === 0 ? '' : label}
              </span>
            ))}
          </div>
          {days.map((day) => (
            <div
              key={day.date}
              className="relative border-l border-line"
              style={{
                backgroundImage:
                  'linear-gradient(to bottom, var(--ag-line) 1px, transparent 1px)',
                backgroundSize: `100% ${HOUR_PX}px`,
              }}
              data-day={day.date}
            >
              {day.closed.map((span) => (
                <div
                  key={`${span.start}-${span.end}`}
                  aria-hidden="true"
                  className="absolute inset-x-0 bg-surface-sunken/60"
                  style={{
                    top: top(span.start),
                    height: ((span.end - span.start) / 60) * HOUR_PX,
                  }}
                />
              ))}
              {/* Columns go by what is drawn, so a short event, drawn taller
                than it lasts, does not cover the next one. */}
              {assignLanes(
                day.events.map((event) => ({
                  ...event,
                  end: Math.max(
                    event.end,
                    event.start + (MIN_EVENT_PX / HOUR_PX) * 60,
                  ),
                })),
              ).map((event) => {
                const eventTop = top(event.start);
                const eventHeight = Math.max(
                  ((event.end - event.start) / 60) * HOUR_PX,
                  MIN_EVENT_PX,
                );
                return (
                  <Link
                    key={event.id}
                    href={event.href}
                    aria-label={event.label}
                    aria-current={event.selected ? 'true' : undefined}
                    className={cx(
                      'absolute z-10 overflow-hidden rounded-md px-2 py-1 text-caption leading-tight no-underline transition-shadow duration-150 hover:shadow-md',
                      'outline-none focus-visible:outline-2 focus-visible:outline-focus',
                      event.pending ? event.color.dashed : event.color.solid,
                      event.selected && 'z-20 ring-2 ring-ink',
                    )}
                    style={{
                      top: eventTop,
                      height: eventHeight - 2,
                      left: `calc(${(event.lane / event.lanes) * 100}% + 2px)`,
                      width: `calc(${100 / event.lanes}% - 4px)`,
                    }}
                  >
                    <span
                      className={cx(
                        'block truncate font-semibold',
                        event.color.title,
                      )}
                    >
                      {event.title}
                    </span>
                    <span className="block truncate tabular-nums text-ink-muted">
                      {event.timeLabel}
                    </span>
                    {eventHeight >= 76 ? (
                      <span className="mt-0.5 block truncate text-ink">
                        {event.client}
                      </span>
                    ) : null}
                  </Link>
                );
              })}
              {day.today && nowMinutes !== null ? (
                <div
                  className="pointer-events-none absolute inset-x-0 z-30 h-px bg-brand"
                  style={{ top: top(nowMinutes) }}
                  data-now-line
                >
                  <span className="sr-only">{labels.now}</span>
                  <span className="absolute -left-1 -top-[3px] size-[7px] rounded-full bg-brand" />
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
