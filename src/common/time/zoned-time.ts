/**
 * Conversions between instants (epoch milliseconds, UTC) and wall-clock time
 * in an IANA time zone, built on `Intl` only. Everything is stored in UTC
 * (RNF06); these helpers are where local time enters and leaves.
 */

/** A calendar date without a time or zone, `YYYY-MM-DD`. */
export type LocalDate = string;

export const MINUTE_MS = 60_000;
export const DAY_MS = 86_400_000;

const LOCAL_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function isValidLocalDate(value: string): boolean {
  const match = LOCAL_DATE_PATTERN.exec(value);
  if (!match) {
    return false;
  }
  const [year, month, day] = [
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
  ];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function parseLocalDate(date: LocalDate): {
  year: number;
  month: number;
  day: number;
} {
  const match = LOCAL_DATE_PATTERN.exec(date);
  if (!match) {
    throw new RangeError(`Invalid local date: ${date}`);
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

/** Wall-clock fields of an instant in a zone, as if they were UTC. */
function wallClockAsUtc(instant: number, timeZone: string): number {
  const field = Object.fromEntries(
    formatterFor(timeZone)
      .formatToParts(new Date(instant))
      .map((part) => [part.type, Number(part.value)]),
  ) as Record<'year' | 'month' | 'day' | 'hour' | 'minute' | 'second', number>;
  return Date.UTC(
    field.year,
    field.month - 1,
    field.day,
    field.hour,
    field.minute,
    field.second,
  );
}

/** How far the zone is ahead of UTC at an instant, in milliseconds. */
export function zoneOffsetMs(instant: number, timeZone: string): number {
  const wholeSecond = Math.floor(instant / 1000) * 1000;
  return wallClockAsUtc(wholeSecond, timeZone) - wholeSecond;
}

/**
 * The instant at which a zone's clocks show `minuteOfDay` on `date`.
 * `minuteOfDay` may be 1440, meaning midnight at the end of the day.
 *
 * A time skipped by a daylight-saving jump resolves to the instant the clocks
 * jump to; a time that happens twice resolves to its first occurrence.
 */
export function zonedTimeToInstant(
  date: LocalDate,
  minuteOfDay: number,
  timeZone: string,
): number {
  const { year, month, day } = parseLocalDate(date);
  const wall = Date.UTC(year, month - 1, day) + minuteOfDay * MINUTE_MS;
  const firstGuess = wall - zoneOffsetMs(wall, timeZone);
  const offset = zoneOffsetMs(firstGuess, timeZone);
  const instant = wall - offset;
  if (zoneOffsetMs(instant, timeZone) === offset) {
    return instant;
  }
  // The wall time falls in a gap: both candidates disagree. Take the later instant.
  return Math.max(instant, firstGuess);
}

/** The calendar date a zone's clocks show at an instant. */
export function localDateOf(instant: number, timeZone: string): LocalDate {
  return new Date(wallClockAsUtc(instant, timeZone)).toISOString().slice(0, 10);
}

export function addDays(date: LocalDate, days: number): LocalDate {
  const { year, month, day } = parseLocalDate(date);
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10);
}

/** 0 (Sunday) to 6 (Saturday). */
export function weekdayOf(date: LocalDate): number {
  const { year, month, day } = parseLocalDate(date);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}
