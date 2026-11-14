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

export interface AvailabilityInput {
  /** IANA zone the working hours are written in. */
  timeZone: string;
  /** First local day to compute. */
  from: LocalDate;
  /** Number of local days, starting at `from`. */
  days: number;
  workingHours: readonly WorkingWindow[];
  exceptions: readonly ExceptionWindow[];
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

/**
 * When the resource is open: its weekly hours on each requested day, plus
 * `extra` exceptions, minus `block` exceptions. Bookings are not considered.
 */
export function openWindows(
  input: Pick<
    AvailabilityInput,
    'timeZone' | 'from' | 'days' | 'workingHours' | 'exceptions'
  >,
): Interval[] {
  const range = rangeOf(input);
  const open: Interval[] = [];

  for (let offset = 0; offset < input.days; offset += 1) {
    const date = addDays(input.from, offset);
    const weekday = weekdayOf(date);
    for (const window of input.workingHours) {
      if (window.weekday === weekday) {
        open.push({
          start: zonedTimeToInstant(date, window.startMinute, input.timeZone),
          end: zonedTimeToInstant(date, window.endMinute, input.timeZone),
        });
      }
    }
  }

  for (const exception of input.exceptions) {
    if (exception.type === 'extra') {
      open.push({
        start: Math.max(exception.start, range.start),
        end: Math.min(exception.end, range.end),
      });
    }
  }

  const blocks = input.exceptions.filter(
    (exception) => exception.type === 'block',
  );
  return subtractIntervals(mergeIntervals(open), mergeIntervals(blocks));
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
