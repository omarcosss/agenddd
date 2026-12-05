/** Wall-clock time of an instant in a zone, as if it were UTC. */
function wallClockAsUtc(instant: number, timeZone: string): number {
  const field = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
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

/**
 * Turns the value of an `<input type="datetime-local">` (`2026-11-20T08:00`),
 * read as wall-clock time in `timeZone`, into an ISO instant for the API.
 * Returns `''` for an empty or malformed value, which the API rejects.
 */
export function zonedDateTimeToIso(value: string, timeZone: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!match) {
    return '';
  }
  const [year, month, day, hour, minute] = match.slice(1).map(Number) as [
    number,
    number,
    number,
    number,
    number,
  ];
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  const guess = wall - (wallClockAsUtc(wall, timeZone) - wall);
  const instant = wall - (wallClockAsUtc(guess, timeZone) - guess);
  return new Date(instant).toISOString();
}

/** Today's date, `YYYY-MM-DD`, on the calendar of a zone. */
export function todayIn(timeZone: string, now = new Date()): string {
  return new Date(wallClockAsUtc(now.getTime(), timeZone))
    .toISOString()
    .slice(0, 10);
}

/** A calendar day `days` after `date` (`YYYY-MM-DD`), with no time zone involved. */
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year!, month! - 1, day! + days))
    .toISOString()
    .slice(0, 10);
}

/** The day (`YYYY-MM-DD`) and the minutes since midnight of an instant, on the clock of a zone. */
export function zonedDayMinutes(
  instant: string | Date,
  timeZone: string,
): { date: string; minutes: number } {
  const wall = wallClockAsUtc(new Date(instant).getTime(), timeZone);
  const day = 24 * 60 * 60 * 1000;
  return {
    date: new Date(wall).toISOString().slice(0, 10),
    minutes: Math.floor((((wall % day) + day) % day) / 60000),
  };
}

/** The Monday of the week that holds `date` (`YYYY-MM-DD`). */
export function weekStart(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  const weekday = new Date(Date.UTC(year!, month! - 1, day!)).getUTCDay();
  return addDays(date, -((weekday + 6) % 7));
}

/** `value` when it is a real calendar day, `YYYY-MM-DD`; else `null`. For dates from the URL. */
export function validDate(value: string | undefined): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  const time = Date.parse(`${value}T00:00:00Z`);
  // Parsing rolls `02-31` over into March: it must read back the same.
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value)
    ? value
    : null;
}
