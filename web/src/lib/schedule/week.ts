/*
 * The weekly hours as the forms hold them, and the simple view of them:
 * groups of days that share opening hours and, at most, one break.
 */

/** Periods a day can have; the forms and the actions read the same names. */
export const PERIODS_PER_DAY = 3;
/** Monday first, as on the calendar. 0 is Sunday. */
export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0] as const;

export interface Period {
  start: string;
  end: string;
}

/** `PERIODS_PER_DAY` periods for each weekday, by its number; unused ones are empty. */
export type Week = Period[][];

export interface Group {
  days: number[];
  start: string;
  end: string;
  break?: Period;
}

/** The times the simple view offers: every half hour of a day. */
export const HALF_HOURS = Array.from(
  { length: 48 },
  (_, index) =>
    `${String(Math.floor(index / 2)).padStart(2, '0')}:${index % 2 ? '30' : '00'}`,
);

const periodsOfDay = (periods: Period[]): Period[] =>
  Array.from(
    { length: PERIODS_PER_DAY },
    (_, index) => periods[index] ?? { start: '', end: '' },
  );

export function toWeek(
  windows: readonly (Period & { weekday: number })[],
): Week {
  return Array.from({ length: 7 }, (_, weekday) =>
    periodsOfDay(
      windows
        .filter((window) => window.weekday === weekday)
        .map(({ start, end }) => ({ start, end })),
    ),
  );
}

/** A day as one group's hours: `null` when closed, `false` when it does not fit. */
function dayHours(periods: Period[]): Omit<Group, 'days'> | null | false {
  const filled = periods
    .filter(({ start, end }) => start || end)
    .toSorted((a, b) => a.start.localeCompare(b.start));
  const [first, second, third] = filled;
  if (!first) {
    return null;
  }
  const times = filled.flatMap(({ start, end }) => [start, end]);
  const ascending = times.every(
    (time, index) => index === 0 || (times[index - 1] ?? '') < time,
  );
  if (third || !ascending || !times.every((t) => HALF_HOURS.includes(t))) {
    return false;
  }
  return second
    ? {
        start: first.start,
        end: second.end,
        break: { start: first.end, end: second.start },
      }
    : { start: first.start, end: first.end };
}

/** Days with the same hours as one group; `null` when some day does not fit. */
export function toGroups(week: Week): Group[] | null {
  const groups = new Map<string, Group>();
  for (const weekday of WEEKDAYS) {
    const hours = dayHours(week[weekday] ?? []);
    if (hours === false) {
      return null;
    }
    if (hours) {
      const key = JSON.stringify(hours);
      const group = groups.get(key) ?? { ...hours, days: [] };
      group.days.push(weekday);
      groups.set(key, group);
    }
  }
  return [...groups.values()];
}

export function fromGroups(groups: readonly Group[]): Week {
  return Array.from({ length: 7 }, (_, weekday) => {
    const group = groups.find(({ days }) => days.includes(weekday));
    if (!group) {
      return periodsOfDay([]);
    }
    return periodsOfDay(
      group.break
        ? [
            { start: group.start, end: group.break.start },
            { start: group.break.end, end: group.end },
          ]
        : [{ start: group.start, end: group.end }],
    );
  });
}

export type GroupProblem =
  'noDays' | 'missingTime' | 'endBeforeStart' | 'breakOutside';

/** What keeps a group from being saved; one left entirely empty is just ignored. */
export function groupProblem(group: Group): GroupProblem | null {
  const { days, start, end, break: pause } = group;
  if (days.length === 0) {
    return start || end || pause?.start || pause?.end ? 'noDays' : null;
  }
  if (!start || !end || (pause && (!pause.start || !pause.end))) {
    return 'missingTime';
  }
  if (end <= start) {
    return 'endBeforeStart';
  }
  if (
    pause &&
    !(start < pause.start && pause.start < pause.end && pause.end < end)
  ) {
    return 'breakOutside';
  }
  return null;
}
