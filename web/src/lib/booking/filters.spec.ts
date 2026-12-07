import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FILTERS,
  filterQuery,
  periodQuery,
  readFilters,
  withBookingSearch,
} from './filters';

const ZONE = 'America/Sao_Paulo';
const NOW = new Date('2026-12-05T01:00:00Z');

describe('booking filters', () => {
  it('reads unknown values as the defaults and keeps them out of the URL', () => {
    const filters = readFilters({ period: 'nope', status: 'nope' });
    expect(filters).toEqual(DEFAULT_FILTERS);
    expect(filterQuery(filters)).toBe('');
    expect(filterQuery({ ...filters, status: 'all' })).toBe('status=all');
  });

  it('takes days from the clock of the business', () => {
    // 01:00 UTC on the 5th is still the 4th in São Paulo.
    expect(periodQuery(readFilters({ period: 'today' }), ZONE, NOW)).toEqual({
      from: '2026-12-04T03:00:00.000Z',
      to: '2026-12-05T03:00:00.000Z',
    });
  });

  it('searches all dates and statuses by default and composes with explicit filters', () => {
    const search = withBookingSearch(DEFAULT_FILTERS, '  a2b4  ');
    expect(search).toMatchObject({ q: 'a2b4', period: 'all', status: 'all' });
    expect(filterQuery(search)).toBe('q=a2b4');
    expect(readFilters({ q: 'a2b4' })).toEqual(search);

    const narrowed = readFilters({
      q: 'a2b4',
      period: 'upcoming',
      status: 'confirmed',
    });
    expect(filterQuery(narrowed)).toBe(
      'q=a2b4&period=upcoming&status=confirmed',
    );
    expect(withBookingSearch(search, '')).toEqual(DEFAULT_FILTERS);
    expect(readFilters({ q: ['a2b4', 'c3d5'] })).toEqual(DEFAULT_FILTERS);
  });

  it('includes the last day of a custom range', () => {
    const filters = readFilters({
      period: 'custom',
      from: '2026-12-10',
      to: '2026-12-11',
    });
    expect(periodQuery(filters, ZONE, NOW)).toEqual({
      from: '2026-12-10T03:00:00.000Z',
      to: '2026-12-12T03:00:00.000Z',
    });
  });
});
