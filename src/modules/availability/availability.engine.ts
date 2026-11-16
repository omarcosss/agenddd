import {
  addDays,
  MINUTE_MS,
  weekdayOf,
  zonedTimeToInstant,
  type LocalDate,
} from '../../common/time/zoned-time.js';

/**
 * The availability engine: pure functions, no I/O, no clock. Given a
 * resource's hours, exceptions and existing bookings, it answers which
 * slots a service of a given duration can still start in.
 *
 * Every interval is half-open, `[start, end)`, in epoch milliseconds (UTC),
 * so intervals that touch do not overlap. That matches `booking.period`.
 */
export interface Interval {
  start: number;
  end: number;
}

export interface WorkingWindow {
  /** 0 (Sunday) to 6 (Saturday). */
  weekday: number;
  /** Minutes after local midnight. */
  startMinute: number;
  endMinute: number;
}

export interface ExceptionWindow extends Interval {
  /** `block` removes time (holiday, time off); `extra` adds it (an extra shift). */
  type: 'block' | 'extra';
}

/** Weekly hours and one-off exceptions, written in the local time of `timeZone`. */
export interface Schedule {
  timeZone: string;
  workingHours: readonly WorkingWindow[];
  exceptions: readonly ExceptionWindow[];
}

export interface AvailabilityInput {
  /** IANA zone of the resource: its own hours are written in it, and the days are counted in it. */
  timeZone: string;
  /** First local day to compute. */
  from: LocalDate;
  /** Number of local days, starting at `from`. */
  days: number;
  /** The resource's own weekly hours. Ignored when it uses the establishment's. */
  workingHours: readonly WorkingWindow[];
  /** The resource's own exceptions. */
  exceptions: readonly ExceptionWindow[];
  /** The establishment's hours and exceptions, in the tenant's zone. */
  business?: Schedule;
  /** Whether the resource opens when the establishment does, instead of on its own hours. */
  usesBusinessHours?: boolean;
  /** Time already taken, typically confirmed bookings. */
  busy: readonly Interval[];
  durationMinutes: number;
  /** Slots start on this grid, counted from the start of each open window. */
  slotIntervalMinutes: number;
  /** Slots may not start before this instant (now plus the minimum notice). */
  notBefore?: number;
  /** Slots may not start after this instant (now plus the booking horizon). */
  notAfter?: number;
}

export function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end;
}

/** Sorts intervals and joins those that overlap or touch. Empty ones are dropped. */
export function mergeIntervals(intervals: readonly Interval[]): Interval[] {
  const sorted = intervals
    .filter((interval) => interval.start < interval.end)
    .map((interval) => ({ ...interval }))
    .sort((a, b) => a.start - b.start);
  const merged: Interval[] = [];
  for (const interval of sorted) {
    const last = merged.at(-1);
    if (last && interval.start <= last.end) {
      last.end = Math.max(last.end, interval.end);
    } else {
      merged.push(interval);
    }
  }
  return merged;
}

/** What is left of `base` after removing `removed`. Both must be merged. */
export function subtractIntervals(
  base: readonly Interval[],
  removed: readonly Interval[],
): Interval[] {
  const result: Interval[] = [];
  let index = 0;
  for (const interval of base) {
    let cursor = interval.start;
    while (index < removed.length && removed[index]!.end <= cursor) {
      index += 1;
    }
    let scan = index;
    while (scan < removed.length && removed[scan]!.start < interval.end) {
      const cut = removed[scan]!;
      if (cut.start > cursor) {
        result.push({ start: cursor, end: cut.start });
      }
      cursor = Math.max(cursor, cut.end);
      scan += 1;
    }
    if (cursor < interval.end) {
      result.push({ start: cursor, end: interval.end });
    }
  }
  return result;
}

/** The instants covered by the requested local days. */
export function rangeOf(
  input: Pick<AvailabilityInput, 'timeZone' | 'from' | 'days'>,
): Interval {
  return {
    start: zonedTimeToInstant(input.from, 0, input.timeZone),
    end: zonedTimeToInstant(addDays(input.from, input.days), 0, input.timeZone),
  };
}

/** The weekly hours of a schedule on the given local days, as instants. */
function weeklyWindows(
  hours: readonly WorkingWindow[],
  timeZone: string,
  from: LocalDate,
  days: number,
): Interval[] {
  const windows: Interval[] = [];
  for (let offset = 0; offset < days; offset += 1) {
    const date = addDays(from, offset);
    const weekday = weekdayOf(date);
    for (const window of hours) {
      if (window.weekday === weekday) {
        windows.push({
          start: zonedTimeToInstant(date, window.startMinute, timeZone),
          end: zonedTimeToInstant(date, window.endMinute, timeZone),
        });
      }
    }
  }
  return windows;
}

const ofType = (
  exceptions: readonly ExceptionWindow[],
  type: ExceptionWindow['type'],
): Interval[] =>
  mergeIntervals(exceptions.filter((exception) => exception.type === type));

const clip = (intervals: readonly Interval[], range: Interval): Interval[] =>
  mergeIntervals(
    intervals.map((interval) => ({
      start: Math.max(interval.start, range.start),
      end: Math.min(interval.end, range.end),
    })),
  );

const add = (open: readonly Interval[], extra: readonly Interval[]) =>
  mergeIntervals([...open, ...extra]);

/**
 * When the resource is open on the requested days, before bookings:
 *
 * 1. the base is the establishment's weekly hours when the resource uses
 *    them, and otherwise its own, which replace them;
 * 2. the establishment's blocks are removed, for every resource;
 * 3. the establishment's extra hours are added, for resources that use its
 *    hours;
 * 4. the resource's blocks are removed;
 * 5. the resource's extra hours are added.
 *
 * Each step works on the result of the previous one, so a resource's extra
 * hours open time that one of its own blocks or the establishment closed.
 */
export function openWindows(
  input: Pick<
    AvailabilityInput,
    | 'timeZone'
    | 'from'
    | 'days'
    | 'workingHours'
    | 'exceptions'
    | 'business'
    | 'usesBusinessHours'
  >,
): Interval[] {
  const range = rangeOf(input);
  const business = input.business;
  const inherits = Boolean(input.usesBusinessHours && business);

  // The establishment's days may start earlier or later than the resource's:
  // its hours are taken a day on each side, then clipped to the range.
  const base =
    inherits && business
      ? weeklyWindows(
          business.workingHours,
          business.timeZone,
          addDays(input.from, -1),
          input.days + 2,
        )
      : weeklyWindows(
          input.workingHours,
          input.timeZone,
          input.from,
          input.days,
        );

  let open = clip(base, range);
  if (business) {
    open = subtractIntervals(open, ofType(business.exceptions, 'block'));
    if (inherits) {
      open = add(open, clip(ofType(business.exceptions, 'extra'), range));
    }
  }
  open = subtractIntervals(open, ofType(input.exceptions, 'block'));
  return add(open, clip(ofType(input.exceptions, 'extra'), range));
}

/**
 * The slots in which the service can start, in ascending order.
 *
 * A slot is offered when it lies entirely inside an open window, overlaps
 * nothing in `busy`, and starts between `notBefore` and `notAfter`.
 */
export function computeSlots(input: AvailabilityInput): Interval[] {
  if (
    input.days < 1 ||
    input.durationMinutes < 1 ||
    input.slotIntervalMinutes < 1
  ) {
    return [];
  }
  const duration = input.durationMinutes * MINUTE_MS;
  const step = input.slotIntervalMinutes * MINUTE_MS;
  const busy = mergeIntervals(input.busy);
  const slots: Interval[] = [];
  let busyIndex = 0;

  for (const window of openWindows(input)) {
    for (
      let start = window.start;
      start + duration <= window.end;
      start += step
    ) {
      const slot = { start, end: start + duration };
      while (busyIndex < busy.length && busy[busyIndex]!.end <= slot.start) {
        busyIndex += 1;
      }
      const taken = busyIndex < busy.length && overlaps(slot, busy[busyIndex]!);
      const tooSoon =
        input.notBefore !== undefined && slot.start < input.notBefore;
      const tooFar =
        input.notAfter !== undefined && slot.start > input.notAfter;
      if (!taken && !tooSoon && !tooFar) {
        slots.push(slot);
      }
    }
  }
  return slots;
}

/** Whether a service may start at exactly `start`. */
export function isSlotAvailable(
  input: AvailabilityInput,
  start: number,
): boolean {
  return computeSlots(input).some((slot) => slot.start === start);
}
