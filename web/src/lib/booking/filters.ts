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
  period: Period;
  status: BookingStatus | 'all';
  resource: string;
  client: string;
  /** Only with the `custom` period: `YYYY-MM-DD`, both inclusive. */
  from: string;
  to: string;
}

export const DEFAULT_FILTERS: BookingFilterValues = {
  period: 'upcoming',
  status: 'confirmed',
  resource: '',
  client: '',
  from: '',
  to: '',
};

/** What the URL says, with anything unknown read as the default. */
export function readFilters(
  query: Partial<Record<keyof BookingFilterValues, string>>,
): BookingFilterValues {
  const period =
    PERIODS.find((one) => one === query.period) ?? DEFAULT_FILTERS.period;
  const custom = period === 'custom';
  return {
    period,
    status:
      query.status === 'all'
        ? 'all'
        : (STATUSES.find((one) => one === query.status) ??
          DEFAULT_FILTERS.status),
    resource: query.resource ?? '',
    client: query.client ?? '',
    from: custom ? (validDate(query.from) ?? '') : '',
    to: custom ? (validDate(query.to) ?? '') : '',
  };
}

/** The query string of a set of filters, leaving out what is the default. */
export function filterQuery(filters: BookingFilterValues): string {
  const entries = Object.entries(filters).filter(
    ([key, value]) =>
      value !== DEFAULT_FILTERS[key as keyof BookingFilterValues],
  );
  return new URLSearchParams(entries).toString();
}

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
