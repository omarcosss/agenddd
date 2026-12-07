/* The filters of the staff's bookings list, as the URL carries them. */

import type { BookingStatus } from '@/lib/api/types';
import { addDays, todayIn, validDate, zonedDateTimeToIso } from '@/lib/time';

export const PERIODS = [
  'upcoming',
  'today',
  'week',
  'past',
  'all',
  'custom',
] as const;
export type Period = (typeof PERIODS)[number];

export const STATUSES: readonly BookingStatus[] = [
  'confirmed',
  'quote_requested',
  'quote_sent',
  'cancelled',
  'declined',
  'expired',
];

export interface BookingFilterValues {
  q: string;
  period: Period;
  status: BookingStatus | 'all';
  resource: string;
  client: string;
  /** Only with the `custom` period: `YYYY-MM-DD`, both inclusive. */
  from: string;
  to: string;
}

export const DEFAULT_FILTERS: BookingFilterValues = {
  q: '',
  period: 'upcoming',
  status: 'confirmed',
  resource: '',
  client: '',
  from: '',
  to: '',
};

export const BOOKING_SEARCH_MAX_LENGTH = 100;
const SEARCH_DEFAULTS = {
  ...DEFAULT_FILTERS,
  period: 'all',
  status: 'all',
} satisfies BookingFilterValues;

/** What the URL says, with anything unknown read as the default. */
export function readFilters(
  query: Partial<Record<keyof BookingFilterValues, string | string[]>>,
): BookingFilterValues {
  const value = (key: keyof BookingFilterValues) => {
    const param = query[key];
    return typeof param === 'string' ? param : undefined;
  };
  const q = searchTerm(value('q') ?? '');
  const defaults = q ? SEARCH_DEFAULTS : DEFAULT_FILTERS;
  const period =
    PERIODS.find((one) => one === value('period')) ?? defaults.period;
  const custom = period === 'custom';
  return {
    q,
    period,
    status:
      value('status') === 'all'
        ? 'all'
        : (STATUSES.find((one) => one === value('status')) ?? defaults.status),
    resource: value('resource') ?? '',
    client: value('client') ?? '',
    from: custom ? (validDate(value('from')) ?? '') : '',
    to: custom ? (validDate(value('to')) ?? '') : '',
  };
}

/** The query string of a set of filters, leaving out what is the default. */
export function filterQuery(filters: BookingFilterValues): string {
  const defaults = filters.q ? SEARCH_DEFAULTS : DEFAULT_FILTERS;
  const entries = Object.entries(filters).filter(
    ([key, value]) => value !== defaults[key as keyof BookingFilterValues],
  );
  return new URLSearchParams(entries).toString();
}

/** Change the search defaults while preserving narrower date and status selections. */
export function withBookingSearch(filters: BookingFilterValues, input: string) {
  const q = searchTerm(input);
  const previous = filters.q ? SEARCH_DEFAULTS : DEFAULT_FILTERS;
  const next = q ? SEARCH_DEFAULTS : DEFAULT_FILTERS;
  return {
    ...filters,
    q,
    period: filters.period === previous.period ? next.period : filters.period,
    status: filters.status === previous.status ? next.status : filters.status,
  };
}

const searchTerm = (input: string) =>
  input.trim().slice(0, BOOKING_SEARCH_MAX_LENGTH).trimEnd();

/** The instants and the order a period asks of the API, on the business's clock. */
export function periodQuery(
  { period, from, to }: BookingFilterValues,
  timeZone: string,
  now = new Date(),
): { from?: string; to?: string; order?: 'desc' } {
  const today = todayIn(timeZone, now);
  const startOf = (day: string) => zonedDateTimeToIso(`${day}T00:00`, timeZone);
  switch (period) {
    case 'upcoming':
      return { from: now.toISOString() };
    case 'today':
      return { from: startOf(today), to: startOf(addDays(today, 1)) };
    case 'week':
      return { from: startOf(today), to: startOf(addDays(today, 7)) };
    case 'past':
      return { to: now.toISOString(), order: 'desc' };
    case 'all':
      return { order: 'desc' };
    case 'custom':
      return {
        from: from ? startOf(from) : undefined,
        to: to ? startOf(addDays(to, 1)) : undefined,
      };
  }
}
