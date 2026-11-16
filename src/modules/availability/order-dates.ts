import {
  addDays,
  localDateOf,
  MINUTE_MS,
  type LocalDate,
} from '../../common/time/zoned-time.js';
import { openWindows, type Schedule } from './availability.engine.js';

/** Longest range of days one query may ask for. */
export const MAX_ORDER_DATE_RANGE_DAYS = 62;

export interface OrderDatesInput {
  /** The establishment's hours and exceptions, in the tenant's zone. Days are counted in it too. */
  business: Schedule;
  /** First and last local day, both included. */
  from: LocalDate;
  to: LocalDate;
  /** Pickup times start on this grid, counted from the start of each open window. */
  slotIntervalMinutes: number;
  /** Confirmed orders the establishment takes per local day; `null` is no limit. */
  capacity: number | null;
  /** Confirmed orders already taken, by local day. */
  confirmedPerDay: ReadonlyMap<LocalDate, number>;
  /** No pickup before this instant: now plus the production time, for clients. */
  notBefore: number;
  /** No pickup after this instant: the booking horizon, for clients. */
  notAfter?: number;
}

export interface OrderDate {
  date: LocalDate;
  /** Orders the day still takes; `null` when there is no limit. */
  remaining: number | null;
  /** Instants at which the order can be picked up or delivered. Empty when the day is full. */
  pickupTimes: number[];
}

/** Local days from `from` to `to`, both included; empty when `to` is before `from`. */
export function daysBetween(from: LocalDate, to: LocalDate): number {
  const span =
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
    86_400_000;
  return Math.max(span + 1, 0);
}

/**
 * The days an order can be picked up (RF19). A day is offered when the
 * establishment is open on it (its weekly hours, minus its blocks, plus its
 * extra hours) at a time no earlier than `notBefore` and no later than
 * `notAfter`. A day that reached its capacity is still listed, with no
 * pickup times, so it can be shown as full. Closed days are not listed.
 */
export function computeOrderDates(input: OrderDatesInput): OrderDate[] {
  const days = Math.min(
    daysBetween(input.from, input.to),
    MAX_ORDER_DATE_RANGE_DAYS,
  );
  if (days < 1 || input.slotIntervalMinutes < 1) {
    return [];
  }
  const { business } = input;
  const open = openWindows({
    timeZone: business.timeZone,
    from: input.from,
    days,
    workingHours: business.workingHours,
    exceptions: business.exceptions,
  });

  const step = input.slotIntervalMinutes * MINUTE_MS;
  const timesByDay = new Map<LocalDate, number[]>();
  for (const window of open) {
    for (let time = window.start; time < window.end; time += step) {
      const tooSoon = time < input.notBefore;
      const tooFar = input.notAfter !== undefined && time > input.notAfter;
      if (!tooSoon && !tooFar) {
        const date = localDateOf(time, business.timeZone);
        timesByDay.set(date, [...(timesByDay.get(date) ?? []), time]);
      }
    }
  }

  const result: OrderDate[] = [];
  for (let offset = 0; offset < days; offset += 1) {
    const date = addDays(input.from, offset);
    const times = timesByDay.get(date);
    if (!times) {
      continue;
    }
    const remaining =
      input.capacity === null
        ? null
        : Math.max(input.capacity - (input.confirmedPerDay.get(date) ?? 0), 0);
    result.push({
      date,
      remaining,
      pickupTimes: remaining === 0 ? [] : times,
    });
  }
  return result;
}
